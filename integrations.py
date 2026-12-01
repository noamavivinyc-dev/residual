"""Configuration visibility and read-only authentication checks. No model calls."""
import os, importlib.util, urllib.request, urllib.error, json, asyncio
from datetime import timedelta
from flashpoint import ENDPOINT

def configuration():
    flags = {k:bool(os.environ.get(k)) for k in ('ANTHROPIC_API_KEY','ANTHROPIC_MODEL','TAVILY_API_KEY','FLASHPOINT_ACCESS_TOKEN')}
    sdk = bool(importlib.util.find_spec('mcp'))
    return {'live':all(flags[k] for k in ('ANTHROPIC_API_KEY','ANTHROPIC_MODEL','TAVILY_API_KEY')),
            'flashpoint':flags['FLASHPOINT_ACCESS_TOKEN'] and sdk,'credentials':flags,'mcp_sdk':sdk}

async def inspect_flashpoint():
    from mcp import ClientSession
    from mcp.client.streamable_http import streamablehttp_client
    async with streamablehttp_client(ENDPOINT,headers={'Authorization':'Bearer '+os.environ['FLASHPOINT_ACCESS_TOKEN']},timeout=timedelta(seconds=20),sse_read_timeout=timedelta(seconds=20)) as (read,write,_):
        async with ClientSession(read,write,read_timeout_seconds=timedelta(seconds=20)) as session:
            await session.initialize()
            result = await session.list_tools()
            tool = next((t for t in result.tools if t.name == 'tool_survey'),None)
            if not tool or 'brief' not in tool.inputSchema.get('properties',{}):
                raise ValueError('Expected tool_survey brief contract was not returned.')
            return {'status':'verified','detail':'Authenticated MCP session; tool_survey brief schema verified. No survey created.'}

def check_connections():
    rows = {}
    key = os.environ.get('ANTHROPIC_API_KEY')
    if key:
        try:
            req = urllib.request.Request('https://api.anthropic.com/v1/models',headers={'x-api-key':key,'anthropic-version':'2023-06-01'})
            with urllib.request.urlopen(req,timeout=20) as r: models = json.load(r)
            selected = os.environ.get('ANTHROPIC_MODEL')
            available = {m['id'] for m in models.get('data',[])}
            rows['anthropic'] = {'status':'verified' if selected in available else 'attention','detail':'Authentication verified. Selected model '+('listed.' if selected in available else 'not in first model page; check ANTHROPIC_MODEL.' )}
        except Exception:
            rows['anthropic'] = {'status':'failed','detail':'Authentication check failed. Check key, network and provider availability.'}
    else: rows['anthropic'] = {'status':'missing','detail':'Add the event API key and enabled model ID when available. No model has been called.'}
    # A real Tavily search consumes quota; credential presence alone is not a verified integration.
    rows['tavily'] = {'status':'configured' if os.environ.get('TAVILY_API_KEY') else 'missing','detail':'Verified by the next live research search.' if os.environ.get('TAVILY_API_KEY') else 'Add a Tavily API key to enable web research.'}
    if configuration()['flashpoint']:
        try: rows['flashpoint'] = asyncio.run(inspect_flashpoint())
        except Exception: rows['flashpoint'] = {'status':'failed','detail':'MCP authentication or schema check failed. Reconnect through official OAuth; tokens expire.'}
    else: rows['flashpoint'] = {'status':'missing','detail':'Use an authenticated MCP client, or add an authorized MCP token. Draft export works offline.'}
    return rows
