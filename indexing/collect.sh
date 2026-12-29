#!/usr/bin/env bash
set -euo pipefail
# Prefix only: no bulk mirror, no full web text/large transfer or personal PC.
root=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d); trap 'rm -rf -- "$work"' EXIT
out=${1:-indexing-output}
mkdir -p "$out"
# Bounded incremental snapshot prefix configured by the verified automation. No bulk mirror.
bytes=$(node -e 'const s=JSON.parse(require("fs").readFileSync(process.argv[1]));if(!Number.isSafeInteger(s.prefix_mib)||s.prefix_mib<4||s.prefix_mib>64)throw Error("bounded range");console.log(s.prefix_mib*1024*1024)' "$root/state.json")
export GT_PREFIX_BYTES="$bytes"
curl --proto '=https' --fail --silent --show-error --connect-timeout 10 --max-time 40 --max-filesize 1048576 https://api.mwmbl.org/api/v1/search/dumps -o "$work/gt-mwmbl-dumps.json"
node --input-type=module - "$work" <<'JS'
import fs from 'node:fs';const d=process.argv[2],list=JSON.parse(fs.readFileSync(d+'/gt-mwmbl-dumps.json')); const m=list[0];if(!m||m.license!=='CC-BY-NC-SA-4.0'||m.page_size!==4096||!Number.isSafeInteger(m.compressed_size)||m.compressed_size<Number(process.env.GT_PREFIX_BYTES)||!/^https:\/\/f\d+\.backblazeb2\.com\/file\/mwmbl-dumps\/index\/[a-zA-Z0-9._/-]+\.zst$/.test(m.url)||m.manifest_url!==m.url+'.json'||!/^([a-f0-9]{64})$/.test(m.sha256))throw Error('unexpected dump manifest');fs.writeFileSync(d+'/source.json',JSON.stringify(m));
JS
url=$(node -pe 'JSON.parse(require("fs").readFileSync(process.argv[1])).url' "$work/source.json")
curl --proto '=https' --fail --silent --show-error --connect-timeout 10 --max-time 40 --max-filesize 1048576 "$url.json" -o "$work/gt-mwmbl-dump-manifest.json"
curl --proto '=https' --fail --silent --show-error --connect-timeout 10 --max-time 150 --range "0-$((bytes-1))" --max-filesize "$bytes" -D "$work/gt-mwmbl-range-hdr" "$url" -o "$work/gt-mwmbl-range.zst"
node --input-type=module - "$work" <<'JS'
import fs from 'node:fs';const d=process.argv[2],a=JSON.parse(fs.readFileSync(d+'/source.json')),b=JSON.parse(fs.readFileSync(d+'/gt-mwmbl-dump-manifest.json'));if(a.sha256!==b.sha256||a.num_pages!==b.num_pages||a.page_size!==b.page_size||a.license!==b.license||fs.statSync(d+'/gt-mwmbl-range.zst').size!==Number(process.env.GT_PREFIX_BYTES))throw Error('range/manifest mismatch');const headers=fs.readFileSync(d+'/gt-mwmbl-range-hdr','utf8');if(!new RegExp('content-range: bytes 0-'+(Number(process.env.GT_PREFIX_BYTES)-1)+'/'+a.compressed_size,'i').test(headers))throw Error('range not honored');
JS
curl --proto '=https' --fail --silent --show-error --connect-timeout 10 --max-time 30 --max-filesize 1048576 https://publicsuffix.org/list/public_suffix_list.dat -o "$work/public_suffix_list.dat"
# zstd returns incomplete-frame error for a bounded prefix. Only complete JSON pages are consumed.
set +e
zstd -dc "$work/gt-mwmbl-range.zst" > "$work/prefix.raw" 2> "$work/decode.log"
rc=$?
set -e
if [ "$rc" -gt 1 ] || [ "$(wc -c < "$work/prefix.raw")" -lt 4096 ]; then cat "$work/decode.log"; exit 1; fi
node "$root/extract-meta.mjs" "$work"
node --input-type=module - "$work" <<'JS'
import fs from 'node:fs';const x=JSON.parse(fs.readFileSync(process.argv[2]+'/extract-summary.json'));if(x.invalidPages!==0||x.distinctRegisteredDomains<100||x.sourcePrefixBytes!==Number(process.env.GT_PREFIX_BYTES))throw Error('invalid metadata batch');
JS
cp "$work/domain-meta.jsonl" "$work/extract-summary.json" "$work/gt-mwmbl-dump-manifest.json" "$out/"
cp "$root/README.txt" "$out/"
(cd "$out"; sha256sum domain-meta.jsonl extract-summary.json gt-mwmbl-dump-manifest.json README.txt > SHA256SUMS)
