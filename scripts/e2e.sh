#!/usr/bin/env bash
# End-to-end check against the local Convex backend (run `pnpm convex` first).
set -euo pipefail
cd "$(dirname "$0")/.."
export CONVEX_AGENT_MODE=anonymous
run() { npx convex run "$@" 2>/dev/null; }
count() { npx convex data "$1" --limit 10000 --format jsonl 2>/dev/null | grep -c '^{' || true; }

for url in https://www.youtube.com/@mkbhd https://bsky.app/profile/jay.bsky.team https://mastodon.social/@Gargron https://www.platformer.news/; do
  echo "add $url -> $(run creators:add "{\"url\":\"$url\"}")"
done
echo "creators=$(count creators) sources=$(count sources) subscriptions=$(count subscriptions) posts=$(count posts)"

before=$(count posts)
for id in $(npx convex data sources --format jsonl 2>/dev/null | node -e 'require("readline").createInterface({input:process.stdin}).on("line",l=>{if(l.startsWith("{"))console.log(JSON.parse(l)._id)})'); do
  run sources:fetchSource "{\"sourceId\":\"$id\"}" >/dev/null
done
echo "second fetch of every source: posts before=$before after=$(count posts)"
run creators:add '{"url":"https://mastodon.social/@Gargron.rss"}' >/dev/null
echo "re-add by direct feed URL: sources=$(count sources) subscriptions=$(count subscriptions)"

run posts:feed '{}' | node -e '
let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const {posts,cursor}=JSON.parse(s);
const sorted=posts.every((p,i)=>i===0||posts[i-1].publishedAt>=p.publishedAt);
console.log(`feed page: ${posts.length} posts, platforms=${[...new Set(posts.map(p=>p.platform))].join(",")}, sorted desc=${sorted}, more=${cursor!==null}`);
for(const p of posts.slice(0,5))console.log(" ",new Date(p.publishedAt).toISOString(),p.platform,(p.title||p.text).slice(0,60).replace(/\n/g," "));
if(!sorted)process.exit(1)})'
echo "sources state:"; npx convex data sources --format jsonl 2>/dev/null | node -e 'require("readline").createInterface({input:process.stdin}).on("line",l=>{if(!l.startsWith("{"))return;const s=JSON.parse(l);console.log(" ",s.platform,s.feedUrl,"failures="+s.failures,"etag="+(s.etag??"-"),"lastModified="+(s.lastModified??"-"),"next in "+Math.round((s.nextFetchAt-Date.now())/60000)+"m")})'
echo "failing sources: $(run sources:failing)"
