"""Check data/stories.js before publishing.  Run from the repo root:  python3 tools/check_stories.py
Exits with an error list if anything would break the site or point money to the wrong place."""
import json,os,re,sys
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),".."))
def load(path,var):
    s=open(os.path.join(ROOT,path)).read();i=s.index(var+"=")+len(var)+1;j=s.rindex(";")
    return json.loads(s[i:j])
D=load("data/stories.js","window.TV_DATA");BANKS=load("data/banks.js","window.TV_BANKS")
idx=open(os.path.join(ROOT,"index.html")).read()
PROV=set(json.loads(re.search(r"const PROV=(\{.*?\});",idx).group(1)))
PROV|={"TP. Hồ Chí Minh","TP Hồ Chí Minh","Hồ Chí Minh","Sài Gòn","Bà Rịa-Vũng Tàu"}
E=[];W=[]
def err(k,m):E.append(f"{k}: {m}")
def warn(k,m):W.append(f"{k}: {m}")
eps={e["n"] for e in D["episodes"]}
for e in D["episodes"]:
    if not re.match(r"^https://(youtu\.be/|www\.youtube\.com/watch\?v=)[\w-]{11}",e.get("y","")):err(f"episode {e.get('n')}","y must be a YouTube link")
seen=set()
for x in D["stories"]:
    k=x.get("key","?")
    if k in seen:err(k,"duplicate key")
    seen.add(k)
    if not re.match(r"^[a-z]-[a-z0-9-]{2,110}$",k):err(k,"key must be lowercase letters, digits and dashes, like s-ten-nguoi")
    t=x.get("type")
    for lang in ("vi","en"):
        v=x.get(lang)
        if not(isinstance(v,list) and len(v)>=2 and isinstance(v[1],str) and len(v[1])>40):err(k,f"{lang} needs [title, story, need] with a real story")
        elif any("TODO" in str(s) for s in v):err(k,f"{lang} still has TODO")
    if t=="family":
        if k!="f-"+x.get("s",""):err(k,"family key must be f-<s>")
        if x.get("ep") not in eps:err(k,"ep must match an episode in episodes")
        if x.get("g") not in("boy","girl"):err(k,"g must be boy or girl")
        if not isinstance(x.get("a"),int):err(k,"a (age) must be a number")
        prov=x.get("p")
    elif t=="fund":
        u=x.get("u","")
        if not u.startswith("https://"):err(k,"u must be the official https link")
        elif k!="o-"+u.split("/")[4] if len(u.split("/"))>4 else True:err(k,"fund key must be o-<4th part of u>")
        if not(isinstance(x.get("o"),list) and len(x["o"])==2):err(k,"o must be [organiser vi, organiser en]")
        prov=x.get("province")
    elif t=="story":
        if k!="s-"+x.get("id",""):err(k,"story key must be s-<id>")
        if not str(x.get("u","")).startswith("https://"):err(k,"u must be the source https link")
        if not(isinstance(x.get("m"),list) and len(x["m"])==2):err(k,"m must be [meta vi, meta en]")
        if not set(x.get("cat") or [])<= {"vendor","elder","animal","child"} or not x.get("cat"):err(k,"cat must use vendor, elder, animal or child")
        if not x.get("n"):err(k,"n (display name) missing")
        prov=x.get("province")
        if not prov:err(k,"story must happen in Vietnam: set province to a Vietnamese province")
    else:
        err(k,"type must be family, fund or story");continue
    if not prov:warn(k,"no province, so it won't appear on the map or get a Tôi đã giúp button")
    elif prov not in PROV:err(k,f"unknown province '{prov}' (add it to PROV in index.html)")
    ph=x.get("ph")
    if ph:
        if ph not in D["art"]:err(k,f"ph '{ph}' has no caption in art")
        elif not(os.path.exists(f"{ROOT}/img/{ph}.svg") or os.path.exists(f"{ROOT}/img/{ph}.jpg")):err(k,f"img/{ph}.svg or .jpg missing")
    a=x.get("account")
    if a is None:
        if t=="family":err(k,"family needs an account")
        else:warn(k,"no account block: the card will only show the source link")
    elif a.get("n"):
        if not re.match(r"^\d{6,19}$",a["n"]):err(k,"account n must be 6-19 digits, no spaces")
        if a.get("b") not in BANKS:err(k,f"bank '{a.get('b')}' not in data/banks.js")
        if not a.get("h"):err(k,"account h (holder name, as the source writes it) missing")
        if not(isinstance(a.get("r"),list) and len(a["r"])==2):err(k,"account r must be [relation vi, relation en]")
        if not(isinstance(a.get("src"),list) and len(a["src"])==2):err(k,"account src must say where the number was copied from [vi, en]")
    elif not(isinstance(a.get("no"),list) and len(a["no"])==2):err(k,"account without n needs no: [how to give vi, en]")
    if x.get("checked") and not re.match(r"^\d{4}-\d{2}-\d{2}$",x["checked"]):err(k,"checked must be YYYY-MM-DD")
    if not x.get("date"):warn(k,"no date, so it is grouped under 'Trước đó' instead of its week")
    elif not re.match(r"^\d{4}-\d{2}-\d{2}$",x["date"]):err(k,"date must be YYYY-MM-DD (when the source published or aired it)")
    if x.get("video") and not re.match(r"^[\w-]{11}$",x["video"]):err(k,"video must be an 11-character YouTube id")
    if x.get("video") and t!="family" and not(isinstance(x.get("vc"),list) and len(x["vc"])==2):err(k,"a video on a non-family story needs vc: [caption vi, caption en] naming the official channel")
    ph=x.get("ph")
    if ph and not os.path.exists(os.path.join(ROOT,"img",ph+".svg")):err(k,f"ph '{ph}' has no img/{ph}.svg")
    elif ph and not os.path.exists(os.path.join(ROOT,"img","mail",ph+".jpg")):err(k,f"img/mail/{ph}.jpg missing: run python3 tools/build_mail_art.py")
for w in W:print("warning ·",w)
for e in E:print("ERROR   ·",e)
print(f"{len(D['stories'])} stories, {len(E)} errors, {len(W)} warnings")
sys.exit(1 if E else 0)
