// Local signing only. Keep .android-private intact for future in-place updates.
import {mkdir,readFile,writeFile,access} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {homedir} from 'node:os';
const folder=resolve('.android-private'),keystore=join(folder,'sanyu-release.jks'),properties=join(folder,'signing.properties');
await mkdir(folder,{recursive:true});
const exists=async p=>{try{await access(p);return true;}catch{return false;}};
if(await exists(keystore)){if(!await exists(properties))throw new Error('Existing signing key has no properties; do not overwrite it.');console.log('Using existing local signing key.');}
else{
 if(await exists(properties))throw new Error('Signing properties exist without a key; inspect before generating a replacement.');
 const password=randomBytes(32).toString('hex');
 const java=process.env.SANYU_JAVA_HOME??join(homedir(),'.jdks','jbr-17.0.14');
 const result=spawnSync(join(java,'bin','keytool.exe'),['-genkeypair','-keystore',keystore,'-storetype','JKS','-alias','sanyu','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Sanyu,OU=Personal,O=Sanyu,C=CN','-storepass:env','SANYU_SIGNING_PASSWORD','-keypass:env','SANYU_SIGNING_PASSWORD','-noprompt'],{env:{...process.env,SANYU_SIGNING_PASSWORD:password},encoding:'utf8'});
 if(result.status!==0)throw new Error('Key generation failed: '+(result.stderr??result.error?.message));
 await writeFile(properties,`storePassword=${password}\nkeyPassword=${password}\nkeyAlias=sanyu\n`,{mode:0o600});
 console.log('Created local release signing key. Preserve .android-private for updates.');
}
