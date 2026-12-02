/*
 * Copyright (c) 2026 PropertyBricks. All Rights Reserved.
 * Proprietary software of Tanmay Nirgude and Sahil Somani. Copying, modification,
 * redistribution, sublicensing or commercial use without written permission is
 * prohibited. See the LICENSE file in the project root.
 */
require('dotenv').config();
const fs=require('fs'),path=require('path'),mime=require('mime-types');
const {Upload}=require('@aws-sdk/lib-storage');
const r2=require('../src/config/r2'), db=require('../src/config/db');
const root=path.resolve(process.env.UPLOAD_ROOT||'./uploads');
const bucket=process.env.R2_BUCKET_NAME, publicUrl=process.env.R2_PUBLIC_URL;
const allowed=new Set(['.jpg','.jpeg','.png','.webp','.gif','.mp4','.mov','.webm','.pdf']);
async function walk(dir){let out=[];for(const e of await fs.promises.readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())out.push(...await walk(p));else out.push(p);}return out;}
(async()=>{
 if(!r2||!bucket||!publicUrl)throw new Error('Configure R2 credentials, bucket and public URL first.');
 if(!fs.existsSync(root))throw new Error(`Upload folder not found: ${root}`);
 const files=await walk(root);let ok=0,failed=0;
 for(const file of files){
  const ext=path.extname(file).toLowerCase();if(!allowed.has(ext))continue;
  const key=path.relative(root,file).split(path.sep).join('/');
  try{
   const existing=await db.query('SELECT id FROM media_files WHERE object_key=$1',[key]);
   if(existing.rowCount){console.log('Skip registered',key);continue;}
   const stat=await fs.promises.stat(file),type=mime.lookup(file)||'application/octet-stream';
   await new Upload({client:r2,params:{Bucket:bucket,Key:key,Body:fs.createReadStream(file),ContentType:type},partSize:10*1024*1024,queueSize:2}).done();
   const url=`${publicUrl.replace(/\/$/,'')}/${key.split('/').map(encodeURIComponent).join('/')}`;
   await db.query(`INSERT INTO media_files(file_name,object_key,file_type,mime_type,file_size,file_url,alt_text)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(object_key) DO NOTHING`,
    [path.basename(file),key,ext==='.pdf'?'document':ext==='.mp4'||ext==='.mov'||ext==='.webm'?'video':'image',type,stat.size,url,path.basename(file)]);
   ok++;console.log('Uploaded',key);
  }catch(e){failed++;console.error('Failed',key,e.message);}
 }
 console.log({uploaded:ok,failed});await db.end();
})().catch(async e=>{console.error(e);try{await db.end();}catch{}process.exit(1);});