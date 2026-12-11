const products=[
{id:1,name:"आटा 5 किलो",category:"किराना",price:220,emoji:"🌾",unit:"पैक"},
{id:2,name:"बासमती चावल 1 किलो",category:"किराना",price:95,emoji:"🍚",unit:"पैक"},
{id:3,name:"ताज़े आलू 1 किलो",category:"फल और सब्ज़ियाँ",price:30,emoji:"🥔",unit:"किलो"},
{id:4,name:"सेब 1 किलो",category:"फल और सब्ज़ियाँ",price:140,emoji:"🍎",unit:"किलो"},
{id:5,name:"दूध 1 लीटर",category:"डेयरी",price:64,emoji:"🥛",unit:"पैक"},
{id:6,name:"दही 400 ग्राम",category:"डेयरी",price:45,emoji:"🥣",unit:"पैक"},
{id:7,name:"नहाने का साबुन",category:"पर्सनल केयर",price:38,emoji:"🧼",unit:"पीस"},
{id:8,name:"टूथपेस्ट",category:"पर्सनल केयर",price:65,emoji:"🪥",unit:"पीस"},
{id:9,name:"नमकीन",category:"अन्य",price:30,emoji:"🥨",unit:"पैक"},
{id:10,name:"चाय 250 ग्राम",category:"किराना",price:125,emoji:"🫖",unit:"पैक"},
{id:11,name:"केले 1 दर्जन",category:"फल और सब्ज़ियाँ",price:60,emoji:"🍌",unit:"दर्जन"},
{id:12,name:"पनीर 200 ग्राम",category:"डेयरी",price:90,emoji:"🧀",unit:"पैक"}
];
let cart=JSON.parse(localStorage.getItem("sgm-cart")||"{}");
const $=s=>document.querySelector(s);
function render(){const q=$("#search").value.toLowerCase(),cat=$("#category").value;const list=products.filter(p=>(cat==="all"||p.category===cat)&&(p.name.toLowerCase().includes(q)||p.category.toLowerCase().includes(q)));$("#productGrid").innerHTML=list.map(p=>`<article class="product"><div class="emoji">${p.emoji}</div><div class="pbody"><small>${p.category} · ${p.unit}</small><h3>${p.name}</h3><div class="price-row"><span class="price">₹${p.price}</span><button class="add" data-add="${p.id}">+ जोड़ें</button></div></div></article>`).join("")||"<p>कोई सामान नहीं मिला।</p>";updateCart()}
function updateCart(){const count=Object.values(cart).reduce((a,b)=>a+b,0);$("#cartCount").textContent=count;localStorage.setItem("sgm-cart",JSON.stringify(cart));const items=products.filter(p=>cart[p.id]);$("#cartItems").innerHTML=items.map(p=>`<div class="cart-line"><div><b>${p.name}</b><div>₹${p.price} × ${cart[p.id]}</div></div><div class="qty"><button data-minus="${p.id}">−</button>${cart[p.id]}<button data-plus="${p.id}">+</button></div></div>`).join("")||"<p>आपका कार्ट खाली है।</p>";$("#total").textContent="₹"+items.reduce((s,p)=>s+p.price*cart[p.id],0)}
function toast(t){$("#toast").textContent=t;$("#toast").style.display="block";setTimeout(()=>$("#toast").style.display="none",2200)}
document.addEventListener("click",e=>{let a=e.target.dataset.add,plus=e.target.dataset.plus,minus=e.target.dataset.minus;if(a){cart[a]=(cart[a]||0)+1;updateCart();toast("कार्ट में जोड़ दिया गया")}if(plus){cart[plus]=(cart[plus]||0)+1;updateCart()}if(minus){cart[minus]--;if(cart[minus]<=0)delete cart[minus];updateCart()}});
$("#search").addEventListener("input",render);$("#category").addEventListener("change",render);
$("#cartButton").onclick=()=>$("#drawer").classList.remove("hidden");$("#closeCart").onclick=()=>$("#drawer").classList.add("hidden");
$("#checkout").addEventListener("submit",e=>{e.preventDefault();if(!Object.keys(cart).length){toast("पहले सामान कार्ट में जोड़ें");return}const f=new FormData(e.target);const order={customer:f.get("name"),phone:f.get("phone"),address:f.get("address"),items:products.filter(p=>cart[p.id]).map(p=>({name:p.name,qty:cart[p.id],price:p.price})),total:products.reduce((s,p)=>s+p.price*(cart[p.id]||0),0),createdAt:new Date().toISOString()};localStorage.setItem("sgm-last-demo-order",JSON.stringify(order));alert("डेमो ऑर्डर तैयार है! कुल ₹"+order.total+"। लाइव ऑर्डर भेजने के लिए backend जोड़ना बाकी है।");cart={};updateCart();e.target.reset();$("#drawer").classList.add("hidden")});
$("#year").textContent=new Date().getFullYear();render();
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));