import fs from 'node:fs'
const file='index.html',html=fs.readFileSync(file,'utf8')
const marker=/const bulletin=(.*);\/\/ DAILY/
const old=JSON.parse(html.match(marker)?.[1]||'[]')
const day=n=>new Date(n+7*3600000).toISOString().slice(0,10)
const now=Date.now(),today=day(now)
if(old[0]?.date===today){console.log('Already updated',today);process.exit(0)}
const clean=s=>s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[\da-f]+|#\d+|amp|apos|quot|lt|gt|nbsp);/gi,(_,v)=>v.startsWith('#')?String.fromCodePoint(Number(v.slice(1).replace('x','0x'))):({amp:'&',apos:"'",quot:'"',lt:'<',gt:'>',nbsp:' '})[v]).replace(/<[^>]*>/g,'').trim()
const norm=s=>s.toLowerCase().replace(/[^\p{L}\d]/gu,'')
const queries=['"quảng cáo" OR "digital marketing" OR "tiếp thị"','site:advertisingvietnam.com OR site:brandsvietnam.com OR site:marketingai.vn','"thương mại điện tử" OR "TikTok Shop" OR "Shopee" OR "Meta Ads"']
const feeds=queries.map(q=>['https://news.google.com/rss/search?hl=vi&gl=VN&ceid=VN:vi&q='+encodeURIComponent('('+q+') when:3d'),'Google News']).concat([['https://marketingai.vn/rss/home.rss','MarketingAI'],['https://cafebiz.vn/rss/home.rss','CafeBiz'],['https://vnexpress.net/rss/kinh-doanh.rss','VnExpress'],['https://genk.vn/rss/home.rss','GenK']])
const relevant=/marketing|quảng cáo|tiếp thị|truyền thông|thương hiệu|thương mại điện tử|bán hàng online|tiktok shop|shopee|social media|livestream bán hàng|meta ads|google ads|chiến dịch|người tiêu dùng|\b(koc|kol|seo|tmđt|influencer)\b/i
async function load([url,name]){
let res=await fetch(url,{signal:AbortSignal.timeout(18000)})
if(!res.ok)throw Error(name+' '+res.status)
const items=[]
for(const block of (await res.text()).split('<item>').slice(1)){
const get=tag=>clean(block.split('<'+tag)[1]?.split('</'+tag+'>')[0].replace(/^[^>]*>/,'')||'')
const source=get('source')||name,link=get('link'),time=Date.parse(get('pubDate').replace(/ ([+-]\d\d)$/,' $100'))
let title=get('title')
if(title.endsWith(' - '+source))title=title.slice(0,-source.length-3)
title=title.split(' | ')[0].trim()
if(!link.startsWith('https://')||!(time<=now&&now-time<72*3600000)||!relevant.test(title)||title.length<20||/tai nạn|bắt giữ|khởi tố|đánh bạc|rao vặt|biển quảng cáo|truy nã/i.test(title))continue
if(/trại giam|phạt tù|lừa đảo|cổ phần|chứng khoán|khối ngoại|quasa\.io|xổ số|trái phiếu|bất động sản|đấu giá/i.test(title+' '+source))continue
if(name==='Google News'&&!/advertising vietnam|brands vietnam|brandsvietnam|marketingai|markettimes|vietnamnet|vnexpress|tạp chí công thương|vneconomy|tuổi trẻ|thanh niên|cafebiz|dân trí|vietnamplus|vtv|znews|theleader|ictnews|genk|think with google|vietnambiz/i.test(source))continue
const type=/ra doanh thu|ứng dụng ai|cách |bài học|hướng dẫn|bí quyết|làm sao|làm thế nào|chiến lược|kinh nghiệm|phân tích|vì sao|tối ưu|case study|giải mã/i.test(title)?1:/shopee|tiktok|google|meta |doanh nghiệp|ra mắt|thương hiệu|hợp tác|doanh thu|lazada|tập đoàn/i.test(title)?2:0
items.push({title,source,link,time,type})
}
console.log(name,items.length)
return items
}
const result=await Promise.allSettled(feeds.map(load))
const all=result.flatMap(r=>r.value||[]).sort((a,b)=>b.time-a.time)
if(!all.length)throw Error('No fresh articles. Keeping previous edition.')
const seen=old.flatMap(d=>d.items),items=[]
for(const diverse of [true,false])for(const a of all){
if(items.length===3)break
if([...seen,...items].some(b=>b.link===a.link||norm(b.title).slice(0,55)===norm(a.title).slice(0,55)))continue
if(diverse&&items.some(b=>b.type===a.type||b.source===a.source))continue
items.push(a)
}
if(!items.length)process.exit(0)
items.sort((a,b)=>b.time-a.time)
console.log(items.map(x=>[x.source,x.title,day(x.time)]))
await addPhotos(items)
const next=[{date:today,items},...old].slice(0,7)
if(!marker.test(html))throw Error('Missing bulletin marker')
fs.writeFileSync(file,html.replace(marker,()=> 'const bulletin='+JSON.stringify(next).replaceAll('<','\\u003c')+';// DAILY'))



async function addPhotos(entries){
await Promise.all(entries.map(async a=>{
try{
const url=new URL(a.link)
if(url.protocol!=='https:'||!['genk.vn','cafebiz.vn','vnexpress.net','marketingai.vn','advertisingvietnam.com'].includes(url.host))return
const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(9000)})
if(!res.ok)return
const tags=(await res.text()).match(/<meta\b[^>]+>/gi)||[]
const tag=tags.find(t=>/["']og:image["']/i.test(t))
const src=tag?.match(/content\s*=\s*["']([^"']+)["']/i)?.[1]
if(src){const image=new URL(src.replaceAll('&amp;','&'),url);if(image.protocol==='https:')a.image=image.href}
}catch{console.log('Illustration:',a.source)}
}))
}

