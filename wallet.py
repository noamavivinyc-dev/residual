"""Flashpoint wallet identity and capped x402 payments. Private keys stay on this Mac."""
import json, os, time, threading, urllib.request, fcntl
from pathlib import Path
from decimal import Decimal
from datetime import datetime, timezone

ORIGIN='https://api.flashpoint.ai'
USDC='0x833589fcd6edb6e08f4c7c32d4f71b54bda02913'
LOCK=threading.RLock()
TOKEN={}
PER_CALL_UNITS=600000
HARD_MAX_USDC=Decimal('250')
# One explicitly approved payment above the per-call limit (for example a
# Prolific recruitment quote). Set only by approved_payment(): bound to the
# calling thread, the exact amount and the payee, and single use.
ALLOWANCE={'units':0,'thread':None,'pay_to':None}
PAY_LOCK=threading.Lock()

def usdc_units(usdc):
    """Exact atomic USDC units (6 decimals) for a decimal amount."""
    return int((Decimal(str(usdc))*1000000).to_integral_value())

class approved_payment:
    """Permit exactly one payment of exactly `usdc` to `pay_to` during this block.

    The person approves that amount and payee in the interface first. Only the
    thread that opened the block can use it, only one such block can be open at
    a time, the cumulative ceiling still applies, and every payment is journaled.
    """
    def __init__(self,usdc,pay_to):
        units=usdc_units(usdc)
        if not 0<units<=int(HARD_MAX_USDC*1000000):raise ValueError('Approved payment must be between 0 and 250 USDC.')
        if not isinstance(pay_to,str) or not pay_to.startswith('0x') or len(pay_to)!=42:
            raise ValueError('An approved payment needs the exact payee address from the payment request.')
        self.units=units;self.pay_to=pay_to.lower()
    def __enter__(self):
        if not PAY_LOCK.acquire(timeout=5):raise ValueError('Another approved payment is in progress.')
        with LOCK:ALLOWANCE.update(units=self.units,thread=threading.get_ident(),pay_to=self.pay_to)
        return self
    def __exit__(self,*exc):
        with LOCK:ALLOWANCE.update(units=0,thread=None,pay_to=None)
        PAY_LOCK.release()
        return False

def journal_path():
    return Path(os.environ.get('SIDEWAYS_DATA_DIR',Path(__file__).parent/'data'))/'wallet-payments.jsonl'

def ceiling():
    cap=Decimal(os.environ.get('FLASHPOINT_MAX_USDC','3'))
    if not cap.is_finite() or not 0<=cap<=HARD_MAX_USDC:raise ValueError('Flashpoint budget must be between 0 and 250 USDC.')
    return cap

def budget():
    cap=ceiling()
    path=journal_path()
    rows=[]
    if path.exists():
        with path.open() as f:
            fcntl.flock(f,fcntl.LOCK_SH)
            rows=[json.loads(line) for line in f if line.strip()]
    reserved=sum(int(row['amount_units']) for row in rows)
    return {'cap_usdc':str(cap),'reserved_usdc':str(Decimal(reserved)/1000000),
            'remaining_usdc':str(max(Decimal(0),cap-Decimal(reserved)/1000000)),
            'authorizations':len(rows),'note':'Conservative authorization reservations; these may exceed settled payments.'}

def account():
    from eth_account import Account
    a=Account.from_key(os.environ['WALLET_PRIVATE_KEY'])
    if a.address.lower()!=os.environ.get('WALLET_ADDRESS','').lower():
        raise ValueError('Wallet private key does not match the configured address.')
    return a

def post(path,payload):
    req=urllib.request.Request(ORIGIN+path,data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=25) as r:return json.load(r)

def token():
    from eth_account.messages import encode_defunct
    with LOCK:
        a=account()
        if TOKEN.get('address')==a.address and TOKEN.get('expires',0)>time.time()+60:return TOKEN['value']
        challenge=post('/auth/wallet/challenge',{})
        message=challenge.get('message_to_sign','')
        if message!='flashpoint-mcp-auth:'+challenge.get('nonce',''):raise ValueError('Unexpected wallet sign-in challenge.')
        signature=a.sign_message(encode_defunct(text=message)).signature.hex()
        result=post('/auth/wallet/token',{'address':a.address,'nonce':challenge['nonce'],'signature':'0x'+signature.removeprefix('0x')})
        value=result.get('access_token') or result.get('token')
        if not isinstance(value,str) or not value:raise ValueError('Flashpoint did not return an access token.')
        TOKEN.update(address=a.address,value=value,expires=time.time()+3500)
        return value

def approved_for_this_call():
    """The open approval, if this thread opened it; otherwise None."""
    with LOCK:
        if ALLOWANCE['units'] and ALLOWANCE['thread']==threading.get_ident():return dict(ALLOWANCE)
    return None

def payment_policy(version,requirements):
    # Support x402 v1 and v2; authorize only exact USDC on Base, at most $0.60/call,
    # unless the person approved one specific larger payment: then only that exact
    # amount, to that exact payee, from the thread that holds the approval.
    grant=approved_for_this_call()
    def ok(r):
        if r.network not in ('base','eip155:8453') or r.scheme!='exact' or r.asset.lower()!=USDC:return False
        amount=int(r.get_amount())
        if 0<amount<=PER_CALL_UNITS:return True
        return bool(grant) and amount==grant['units'] and str(getattr(r,'pay_to','')).lower()==grant['pay_to']
    return [r for r in requirements if ok(r)]

async def reserve_payment(context):
    from x402.schemas import AbortResult
    r=context.selected_requirements
    amount=int(r.get_amount())
    with LOCK:
        if not payment_policy(2,[r]):return AbortResult(reason='Payment outside the research policy.')
        if amount>PER_CALL_UNITS:ALLOWANCE.update(units=0,thread=None,pay_to=None)  # single use
        row={'at':datetime.now(timezone.utc).isoformat(),'amount_units':amount,
             'network':r.network,'asset':r.asset,'pay_to':r.pay_to}
        path=journal_path();path.parent.mkdir(parents=True,exist_ok=True)
        fd=os.open(path,os.O_RDWR|os.O_CREAT|os.O_APPEND,0o600)
        with os.fdopen(fd,'a+') as f:
            fcntl.flock(f,fcntl.LOCK_EX);f.seek(0)
            reserved=sum(int(json.loads(line)['amount_units']) for line in f if line.strip())
            if reserved+amount>ceiling()*1000000:return AbortResult(reason='Local Flashpoint research budget exhausted.')
            f.write(json.dumps(row)+'\n');f.flush();os.fsync(f.fileno())

def client_factory(headers=None,timeout=None,auth=None):
    from x402 import x402Client
    from x402.http.clients.httpx import x402HttpxClient
    from x402.mechanisms.evm.exact.register import register_exact_evm_client
    client=register_exact_evm_client(x402Client(),account(),networks='eip155:8453',policies=[payment_policy])
    client.on_before_payment_creation(reserve_payment)
    return x402HttpxClient(client,headers=headers,timeout=timeout,auth=auth,follow_redirects=False)
