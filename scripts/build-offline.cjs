/* Generate a cache manifest tied to the deployed commit; no personal data. */
const fs=require('node:fs'),path=require('node:path');
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const paths=['index.html','favicon-systema.png','manifest.webmanifest',...['pages','js','css','data','vendor','icons','config'].flatMap(walk).filter(p=>/\.(html|js|css|json|png|svg|webp)$/.test(p))].map(p=>p.replaceAll('\\','/')).sort();
const version=process.env.GITHUB_SHA||require('node:crypto').createHash('sha256').update(paths.map(p=>require('node:crypto').createHash('sha256').update(fs.readFileSync(p)).digest('hex')).join('')).digest('hex').slice(0,24);
fs.writeFileSync('sw-assets.js','self.RPG_ASSETS='+JSON.stringify({version,paths})+';\n');
