/* Thương Về: who tells each story, and therefore who can pass letters on to the family.
   Shared by index.html, letters.html and admin.html. Needs data/stories.js first. */
(function(){
 var HOST={"dantri.com.vn":"báo Dân trí","thanhnien.vn":"báo Thanh Niên","vietnamnet.vn":"báo VietNamNet","sggp.org.vn":"báo Sài Gòn Giải Phóng","givenow.vn":"GiveNow","vnexpress.net":"báo VnExpress","phunuvietnam.vn":"báo Phụ nữ Việt Nam","baocantho.com.vn":"báo Cần Thơ","baogialai.com.vn":"báo Gia Lai","four-paws.org":"FOUR PAWS","animalsasia.org":"Animals Asia","svw.vn":"Save Vietnam's Wildlife","sannhanhieucho.com":"Sân Nhà Nhiều Chó","vietnamplus.vn":"VietnamPlus","nongnghiepmoitruong.vn":"báo Nông nghiệp và Môi trường","vietnam.vn":"vietnam.vn","baomoi.com":"Báo Mới"};
 var byHost=function(u){var h=((u||"").split("/")[2]||"").replace(/^www\./,"");for(var k in HOST)if(h===k||h.slice(-k.length-1)==="."+k)return HOST[k];return h};
 var D=window.TV_DATA||{stories:[]},IX={};
 D.stories.forEach(function(x){if(!x.key)return;var fam=x.type==="family";
  IX[x.key]={key:x.key,type:x.type,
   name:fam?x.nm:(x.nm||x.n||""),
   title:(x.vi&&x.vi[0])||"",titleEn:(x.en&&x.en[0])||"",
   cat:fam?["child"]:(x.cat||(x.type==="fund"?["child"]:[])),
   ph:x.ph||"",province:x.p||x.province||"",
   org:fam?"Mái Ấm Gia Đình Việt":byHost(x.u),
   orgNote:fam?"chương trình Mái Ấm Gia Đình Việt (Quỹ Hoa Sen Home)":byHost(x.u),
   u:fam?"https://maiamgiadinhviet.vn/hoan-canh/"+x.s+"/":x.u};});
 window.TV_STORY=function(k){return IX[k]||null};
 window.TV_ORG=function(k){var s=IX[k];return s?s.org:"Khác"};
 window.TV_ORGNOTE=function(k){var s=IX[k];return s?s.orgNote:""};
})();
