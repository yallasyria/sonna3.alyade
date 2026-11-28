var $=function(i){return document.getElementById(i)};
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
var q="",cat="الكل",prods=[],cart=[],isAdmin=false,first=true,wa="";
function api(u,o){return fetch(u,o).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||"حدث خطأ");return j})})}
function send(u,m,b){return api(u,{method:m,headers:{"Content-Type":"application/json"},body:JSON.stringify(b||{})})}
function drawChips(){var c=["الكل"];prods.forEach(function(x){if(c.indexOf(x.category)<0)c.push(x.category)});if(c.indexOf(cat)<0)cat="الكل";$("chips").hidden=c.length<3;$("chips").innerHTML=c.map(function(k){return '<button class="chip" aria-pressed="'+(k==cat)+'" data-c="'+esc(k)+'">'+esc(k)+'</button>'}).join("")}
function drawGrid(){
 var list=prods.filter(function(x){return (cat=="الكل"||x.category==cat)&&(!q||(x.name+" "+x.description+" "+x.category).indexOf(q)>-1)});drawChips();
 $("grid").innerHTML=list.length?list.map(function(x){return '<div class="card"><span class="tag">'+esc(x.category)+'</span><h3>'+esc(x.name)+'</h3><p>'+esc(x.description)+'</p><div class="row"><span class="price">$'+esc(x.price)+'</span><span>'+(isAdmin?'<button class="btn del" data-d="'+x.id+'">حذف</button>':'')+'<button class="btn" data-a="'+x.id+'">أضف للسلة</button></span></div></div>'}).join(""):'<div class="empty" style="grid-column:1/-1">'+(prods.length?"لا توجد نتائج مطابقة.":"لا توجد حقائب حاليًا. تابعنا قريبًا.")+'</div>'}
function drawCart(){
 var t=0;$("cnt").textContent=cart.length;
 $("items").innerHTML=cart.length?cart.map(function(x,k){t+=Number(x.price);return '<div class="it"><span>'+esc(x.name)+'</span><span>$'+esc(x.price)+' <button class="btn del" data-r="'+k+'">حذف</button></span></div>'}).join(""):'<div class="empty">السلة فارغة.</div>';
 $("tot").textContent="$"+t}
function loadProducts(){return api("/api/products").then(function(p){prods=p;drawGrid()}).catch(function(){})}
function drawSocial(d){var a=[],w=wa=String(d.w||"").replace(/\D/g,""),e=String(d.e||"").trim(),i=String(d.i||"").replace(/^@/,"").replace(/[^A-Za-z0-9._]/g,"");
 if(w)a.push('<a href="https://wa.me/'+w+'" target="_blank" rel="noopener">واتساب</a>');
 if(/^[^\s@<>"']+@[^\s@<>"']+$/.test(e))a.push('<a href="mailto:'+e+'">البريد</a>');
 if(i)a.push('<a href="https://instagram.com/'+i+'" target="_blank" rel="noopener">إنستغرام</a>');
 $("social").innerHTML=a.join("")}
function loadSettings(){return api("/api/settings").then(function(d){drawSocial(d);if(isAdmin&&first){first=false;$("sw").value=d.w||"";$("se").value=d.e||"";$("si").value=d.i||""}}).catch(function(){})}
function loadOrders(){api("/api/admin/orders").then(function(a){$("orders").innerHTML=a.length?a.map(function(o){return '<div class="ord"><b>'+esc(o.name)+'</b> — '+esc(o.contact)+'<br>'+esc(o.items)+'<br>المجموع: $'+esc(o.total)+' — '+(o.status=="done"?"تم التواصل":"جديد")+' <button class="btn del" data-o="'+o.id+'">'+(o.status=="done"?"إعادة كجديد":"تم التواصل")+'</button></div>'}).join(""):'<div class="sub">لا توجد طلبات بعد.</div>'}).catch(function(){})}
function initAdmin(){return api("/api/admin/me").then(function(){isAdmin=true;$("admin").hidden=false;$("alogin").hidden=true;drawGrid();loadSettings();loadOrders()}).catch(function(){})}
function addProd(){
 var n=$("pn").value.trim(),p=parseFloat($("pp").value);
 if(!n||isNaN(p)){$("pmsg").textContent="أدخل الاسم والسعر.";return}
 send("/api/admin/products","POST",{name:n,category:$("pc").value,price:p,description:$("pd").value}).then(function(){["pn","pc","pp","pd"].forEach(function(i){$(i).value=""});$("pmsg").textContent="تم نشر الحقيبة.";loadProducts()}).catch(function(e){$("pmsg").textContent=e.message})}
function saveSet(){send("/api/admin/settings","PUT",{w:$("sw").value,e:$("se").value,i:$("si").value}).then(function(){$("smsg").textContent="تم حفظ الروابط.";loadSettings()}).catch(function(e){$("smsg").textContent=e.message})}
function order(){
 var n=$("cn").value.trim(),c=$("cc").value.trim();
 if(!cart.length){$("msg").textContent="أضف حقيبة أولًا.";return}
 if(!n||!c){$("msg").textContent="أدخل اسمك ووسيلة التواصل.";return}
 var names=cart.map(function(x){return x.name}).join("، ");
 send("/api/orders","POST",{ids:cart.map(function(x){return x.id}),name:n,contact:c}).then(function(){
  cart=[];drawCart();$("msg").textContent="تم إرسال طلبك، وسيتواصل معك مدير الصفحة قريبًا.";
  if(wa){var l=document.createElement("a");l.href="https://wa.me/"+wa+"?text="+encodeURIComponent("مرحبًا، أرسلت طلبًا لشراء: "+names);l.target="_blank";l.rel="noopener";l.textContent=" أو تواصل عبر واتساب";$("msg").appendChild(l)}
 }).catch(function(e){$("msg").textContent=e.message})}
document.addEventListener("click",function(e){
 var t=e.target.closest("button");
 if(e.target.id=="ov"||(t&&t.id=="close"))$("ov").classList.remove("on");
 var a=e.target.closest("#alogin");if(a){e.preventDefault();var pw=prompt("كلمة مرور المدير");if(pw)send("/api/admin/login","POST",{password:pw}).then(initAdmin).catch(function(x){alert(x.message)});return}
 if(!t)return;
 if(t.id=="open")$("ov").classList.add("on");
 if(t.dataset.c){cat=t.dataset.c;drawGrid()}
 if(t.dataset.a){var p=prods.filter(function(x){return x.id==t.dataset.a})[0];if(p&&cart.indexOf(p)<0)cart.push(p);drawCart();$("ov").classList.add("on");$("msg").textContent=""}
 if(t.dataset.r){cart.splice(+t.dataset.r,1);drawCart()}
 if(t.dataset.d&&confirm("حذف هذه الحقيبة؟"))api("/api/admin/products/"+t.dataset.d,{method:"DELETE"}).then(loadProducts)
 if(t.dataset.o)send("/api/admin/orders/"+t.dataset.o,"PUT").then(loadOrders);
 if(t.id=="pay")order();
 if(t.id=="padd")addProd();
 if(t.id=="ssave")saveSet();
});
$("q").addEventListener("input",function(){q=this.value.trim();drawGrid()});
drawCart();loadProducts();loadSettings();initAdmin();
