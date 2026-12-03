# One source for the live class pitch, speaker notes, and hosted script.
STAGE='http://127.0.0.1:8877/#0'
SURVEY='https://flashpointopinions.com/8b3ff66a-3aa1-4b2f-b127-b961bf92f59a'
PARTS=[
 {'slide':'cover','title':'Slide 1: Three things','time':'0:00-0:30',
  'say':['Today, I want to show you three things. A map of the world. A question worth asking. And a way to hear what people actually think.',
         'A map. A question. A conversation. Three parts of one product. We call it Legwork.',
         'Scan this now. Four short questions, anonymous. Your answers are part of the demonstration.'],
  'do':['Pause between the three items. Let the room notice the rhythm. Keep the QR visible. Then go to slide 2.']},
 {'slide':'how','title':'Slide 2: The problem','time':'0:30-0:50',
  'say':['A town meeting hears from the people who can make it to the meeting. I wanted to build something that could ask more people.',
         'Legwork turns a place and a research question into a real survey through Flashpoint. Today: Amherst and Belchertown. Which everyday local problem should come first?'],
  'do':['Switch to the localhost app. The live class survey is already created. Do not create it again.']},
 {'slide':None,'title':'Live demo','time':'0:50-2:35','steps':[
  ('Choose the places','Here is the world. I can search for two places or select them on the map. For today, Amherst and Belchertown are already selected.','Point to the city fields. They should be preselected. Do not press Play demo during the live portion.'),
  ('Give it a real question','Here is the research prompt: what everyday local problem should these towns address first, and what practical change would help? I can replace that with my own question.','Point to the editable Research prompt. Keep the prepared prompt.'),
  ('Show the questionnaire','Legwork turns that prompt into a questionnaire and builds it in Flashpoint. I prepared this one before coming up. Here are the actual questions.','Scroll to the live survey card and expand View the exact survey questions. Show the questions briefly.'),
  ('Ask the room','One shared survey, one QR code. People tell us which town they live, work, or study in. Both and neither are valid answers. That keeps the comparison honest.','Show the QR. Classmates answer on their phones. Allow a short pause.'),
  ('Read the answers','Now I will ask Flashpoint for the completed responses. This is a real API request.','Click Read real answers, then approve once. Keep talking while it runs, usually tens of seconds. Never fill in answers yourself.'),
  ('While it runs','The earlier reporting workflow tested an answer-driven follow-up with simulated respondents. This part asks real people. The map preview is illustrative; this live survey is not. A classroom is a small, self-selected group, so I report who answered, not what an entire town believes.','Explain the distinction once. Do not open the illustrative preview while showing live results.'),
  ('Show the result','Here are the responses that actually came back. The groups come from what people selected, not where I guessed they lived.','Only say this after a successful read. Read one actual count. If empty, say: No completed answers yet. The survey is live, and I can read it again once people finish. If one town has no answers, say so.') ]},
 {'slide':'close','title':'Slide 4: Close','time':'2:35-3:10',
  'say':['What excites me is what comes after the first survey: the next question comes from the answers.',
         'The map makes the question local. Flashpoint makes it possible to ask. And the people tell us what matters.',
         'Legwork. An AI that goes and asks.'],
  'do':['Switch to slide 4. Pause before the final sentence. Leave the QR visible.']},
 {'slide':'guess','title':'Slide 3: Backup','time':'Use only if needed',
  'say':['The survey is already live on Flashpoint. You can answer it from this QR code. If the API read is slow, the responses are still stored, and we can retrieve them afterwards.'],
  'do':['Use this slide if localhost or the live read fails. Do not invent counts or imply the preview is real.']}]
QUESTIONS=[
 ('What is real?','The public class survey, its Flashpoint survey ID and live URL, and the human responses retrieved from it. The map preview uses labeled illustrative values. The earlier reporting example uses provider-run synthetic respondents.'),
 ('What does Flashpoint do?','It builds, validates, hosts, and publishes the survey, collects responses, and returns stored answers through MCP. Legwork supplies the research objective and questionnaire and groups the returned answers.'),
 ('Does selecting a city recruit people there?','No. The QR reaches people who choose to answer. They self-report their town connection. Paid geographic recruitment is a separate capability and was not purchased.'),
 ('What happens next?','The existing reporter workflow demonstrates answer-driven follow-up. Connecting that directly to this new live two-town research flow is the next integration step.'),
 ('Can any prompt work?','The live form accepts your research prompt and creates a short questionnaire. Calls are bounded and saved, and new launches and reads require approval.'),
 ('What does this cost?','The first live class survey used $1.50 in reserved Flashpoint API authorizations to build and publish. A response read is normally about $0.50; model costs are additional.')]
FALLBACKS=['No completed responses: say exactly that. Leave the QR up and move to the close.','No Belchertown responses: show Amherst counts and say there is no second-town sample yet.','A slow or failed API call: show the live link and use slide 3. Do not keep retrying paid reads.','The illustrative preview is a separate demonstration; never describe its prepared figures as class responses.']
def notes(slide):
 for i,p in enumerate(PARTS):
  if p['slide']==slide:
   out=p['time']+'. '+' '.join(p['say'])+' '+' '.join(p['do'])
   if slide=='how':out+=' Demo: '+' '.join(n+': '+s+' '+d for n,s,d in PARTS[i+1]['steps'])
   return out
 raise KeyError(slide)
def markdown(deck_url,scan_url):
 out=['# Legwork: the live class pitch','',f'Slides: {deck_url} | Local app: {STAGE} | Live survey: {SURVEY}','']
 for p in PARTS:
  out += ['## '+p['title']+' ('+p['time']+')','']
  if 'steps' in p:
   for n,s,d in p['steps']:out += ['### '+n,'',s,'','['+d+']','']
  else:out += ['\n\n'.join(p['say']),'','['+' '.join(p['do'])+']','']
 out+=['## Questions','']+[f'**{q}** {a}\n' for q,a in QUESTIONS]+['## Fallbacks','']+FALLBACKS
 return '\n'.join(out)
