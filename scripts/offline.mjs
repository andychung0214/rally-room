import {readdir, readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const site = 'dist/rally-room/browser';
await writeFile(join(site, '3rdpartylicenses.txt'), await readFile(join(site, '..', '3rdpartylicenses.txt')));
const files = (await readdir(site, {recursive:true,withFileTypes:true}))
  .filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
  .map(f => join(f.parentPath, f.name).slice(site.length+1).replaceAll('\\','/')).sort();
const hash = createHash('sha256');
const template = await readFile('scripts/worker.js','utf8');
hash.update(template);
for (const path of files) hash.update(path).update(await readFile(join(site,path)));
const version = hash.digest('hex').slice(0,16);
await writeFile(join(site, 'sw.js'), template.replace("'$VERSION'",JSON.stringify(version)).replace("'$FILES'",JSON.stringify(files)));
await writeFile(join(site,'.nojekyll'),'');
console.log('Offline cache', version, files.length, 'files');
