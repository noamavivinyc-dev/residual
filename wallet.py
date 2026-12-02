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
# Prolific recruitment quote). Set only by approved_payment(); single use.
ALLOWANCE={'units':0}

class approved_payment:
    """Permit exactly one payment of at most `usdc` during this block.

    The person approves the exact quoted amount in the interface first. The
    cumulative ceiling still applies, and every payment is journaled.
    """
    def __init__(self,usdc):
        units=int(Decimal(str(usdc))*1000000)
        if not 0<units<=int(HARD_MAX_USDC*1000000):raise ValueError('Approved payment must be between 0 and 250 USDC.')
        self.units=units
    def __enter__(self):
        with LOCK:ALLOWANCE['units']=self.units
        return self
    def __exit__(self,*exc):
        with LOCK:ALLOWANCE['units']=0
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

def allowed_units():
    with LOCK:return max(PER_CALL_UNITS,ALLOWANCE['units'])

def payment_policy(version,requirements):
    # Support x402 v1 and v2; authorize only exact USDC on Base, at most $0.60/call
    # unless the person approved one specific larger payment (approved_payment).
    limit=allowed_units()
    return [r for r in requirements if r.network in ('base','eip155:8453')
            and r.scheme=='exact' and r.asset.lower()==USDC and 0<int(r.get_amount())<=limit]

async def reserve_payment(context):
    from x402.schemas import AbortResult
    r=context.selected_requirements
    amount=int(r.get_amount())
    with LOCK:
        if not payment_policy(2,[r]):return AbortResult(reason='Payment outside the research policy.')
        if amount>PER_CALL_UNITS:ALLOWANCE['units']=0  # the approved larger payment is single use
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
