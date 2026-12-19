/* Thương Về: open the giver's own banking app with the transfer filled in (VietQR deeplinks, dl.vietqr.io).
   Thương Về never touches the money; this only opens the person's bank app. */
(()=>{
const CODE={"Vietcombank":"vcb","Vietinbank":"icb","VietinBank":"icb","BIDV":"bidv","Agribank":"vba","MB":"mb","MBBank":"mb","Techcombank":"tcb","ACB":"acb","VPBank":"vpb","TPBank":"tpb","Sacombank":"stb","HDBank":"hdb","VietCapitalBank":"vccb","Bản Việt":"vccb","SCB":"scb","VIB":"vib","SHB":"shb","Eximbank":"eib","MSB":"msb","SeABank":"seab","LPBank":"lpb","LienVietPostBank":"lpb","OCB":"ocb","KienLongBank":"klb","Kienlongbank":"klb","NamABank":"nab","Nam A Bank":"nab","BacABank":"bab","Bac A Bank":"bab","PVcomBank":"pvcb","NCB":"ncb","ABBANK":"abb","VietABank":"vab","PGBank":"pgb","VietBank":"vietbank","BaoVietBank":"bvb","COOPBANK":"coopbank","SaigonBank":"sgicb","MBV":"mbv","Vikki":"vikki","GPBank":"gpb","CIMB":"cimb","Woori":"wvn","ShinhanBank":"shbvn","Shinhan":"shbvn","CAKE":"cake","Ubank":"ubank","Timo":"timo","CBBank":"cbb","IndovinaBank":"ivb","HSBC":"hsbc","StandardChartered":"scvn","UOB":"uob","PublicBank":"pbvn","HongLeong":"hlbvn","VRB":"vrb","KBank":"kbank"};
/* bank apps that VietQR can open; f = fills in account, amount and note by itself */
const APPS=[["mb","MB Bank",1],["vcb","VCB Digibank"],["tcb","Techcombank"],["icb","VietinBank iPay",1],["bidv","BIDV SmartBanking",1],["vba","Agribank Plus"],["vpb","VPBank NEO"],["acb","ACB ONE",1],["tpb","TPBank"],["cake","CAKE"],["ocb","OCB OMNI",1],["timo","Timo"],["vib-2","MyVIB"],["lpb","LPBank"],["hdb","HDBank"],["shb","SHB SAHA"],["seab","SeAMobile"],["scb","SCB Mobile"]];
const un=x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D");
const vi=()=>{try{return(localStorage.getItem("gdn-lang")||document.documentElement.lang||"vi")!=="en"}catch(e){return true}};
const T={vi:{h:"Chọn app ngân hàng của bạn",p:"Chọn app bạn đang dùng. Số tài khoản đã được chép sẵn, bạn chỉ cần dán nếu app chưa tự điền.",auto:"Tự điền sẵn",paste:"Dán số tài khoản",last:"Lần trước",x:"Đóng",note:"Hãy kiểm tra tên người nhận trong app trước khi chuyển. Thương Về không nhận tiền.",acc:"Số tài khoản",cp:"Đã chép số tài khoản"},
 en:{h:"Choose your banking app",p:"Pick the app you use. The account number is already copied; just paste it if the app doesn't fill it in.",auto:"Fills in for you",paste:"Paste the account",last:"Last used",x:"Close",note:"Check the recipient's name in the app before sending. Thương Về never receives money.",acc:"Account",cp:"Account number copied"}};
const css=`#tvbk{border:0;padding:0;margin:auto auto 0;width:min(520px,100%);max-height:86vh;overflow:auto;background:var(--bg,#f4f1ea);color:var(--ink,#141414);border-top:5px solid #c9492f;box-shadow:0 -10px 40px #0004}
#tvbk::backdrop{background:#0007}#tvbk .in{padding:18px 18px 22px}#tvbk h3{margin:0 0 4px;font:600 22px/1.2 "Playfair Display",Georgia,serif}#tvbk p{margin:0 0 12px;font-size:14px;line-height:1.55;color:var(--soft,#5b5853)}
#tvbk .acc{display:flex;justify-content:space-between;gap:10px;padding:10px 12px;border:1px dashed var(--line,#14141433);margin:0 0 12px;font-size:14px}#tvbk .acc b{font-family:ui-monospace,monospace;font-size:16px;letter-spacing:.04em}
#tvbk ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
#tvbk li a{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border:1px solid var(--line,#14141433);text-decoration:none;color:inherit;font-size:12.5px;font-weight:600;text-align:center;line-height:1.25;min-height:96px}
#tvbk li a img{width:40px;height:40px;border-radius:10px}#tvbk li a small{font-weight:400;font-size:11px;color:#c9492f}#tvbk li a small.p{color:var(--soft,#5b5853)}
#tvbk .x{position:absolute;right:10px;top:8px;border:0;background:none;font-size:26px;color:var(--soft,#5b5853);cursor:pointer}
#tvbk .n{font-size:12.5px;margin:12px 0 0}
.tvbk-btn{display:none!important}@media (pointer:coarse){.tvbk-btn{display:inline-flex!important}}`;
let d;const ensure=()=>{if(d)return d;const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);d=document.createElement("dialog");d.id="tvbk";document.body.appendChild(d);d.addEventListener("click",e=>{if(e.target===d||e.target.closest(".x"))d.close()});return d};
const copy=async v=>{try{await navigator.clipboard.writeText(v)}catch(e){const x=document.createElement("textarea");x.value=v;document.body.appendChild(x);x.select();document.execCommand("copy");x.remove()}};
/* o = {n: account digits, b: bank name, h: holder, am: amount, tn: note} */
window.TVBank={code:b=>CODE[b],open:async o=>{const t=T[vi()?"vi":"en"],dl=ensure(),code=CODE[o.b];await copy(o.n);
 let last="";try{last=localStorage.getItem("tv-bankapp")||""}catch(e){}
 const q=a=>{const u=new URLSearchParams({app:a});if(code){u.set("ba",o.n+"@"+code);u.set("am",String(Math.max(0,Math.round(+o.am||0))));u.set("tn",un(o.tn||"").slice(0,50));if(o.h)u.set("bn",un(o.h).toUpperCase());u.set("url",location.href.split("#")[0])}return"https://dl.vietqr.io/pay?"+u.toString().replace(/%20/g,"+").replace(/%40/g,"@")};
 const apps=[...APPS].sort((a,b)=>(b[0]===last)-(a[0]===last));
 dl.innerHTML=`<div class="in"><button type="button" class="x" aria-label="${t.x}">×</button><h3>${t.h}</h3><p>${t.p}</p><div class="acc"><span>${t.acc} · ${o.b}</span><b>${o.n}</b></div><ul>${apps.map(([id,nm,f])=>`<li><a href="${q(id)}" data-app="${id}" rel="noopener"><img src="https://cdn.vietqr.io/bank-app-icon/${id}-ios.webp" alt="" loading="lazy" onerror="this.style.visibility='hidden'">${nm}<small class="${f?"":"p"}">${id===last?t.last:f?t.auto:t.paste}</small></a></li>`).join("")}</ul><p class="n">⚠ ${t.note}</p></div>`;
 dl.querySelectorAll("[data-app]").forEach(a=>a.addEventListener("click",()=>{try{localStorage.setItem("tv-bankapp",a.dataset.app)}catch(e){}}));
 dl.showModal()}};
})();
