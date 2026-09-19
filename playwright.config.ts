import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
export default defineConfig({
  testDir:'./tests', timeout:45000, fullyParallel:false, workers:1,
  reporter:[['list'],['json',{outputFile:'artifacts/test-results.json'}]],
  outputDir:'artifacts/test-output',
  use:{baseURL:'http://localhost:5173',viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN',timezoneId:'Asia/Shanghai',
    launchOptions:existsSync(edge)?{executablePath:edge}:{},screenshot:'only-on-failure',trace:'retain-on-failure'},
});
