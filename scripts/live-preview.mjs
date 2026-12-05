import {chromium} from '@playwright/test';
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
try{const page=await browser.newPage({viewport:{width:1440,height:1100}});await page.goto('http://127.0.0.1:5173/');await page.locator('.office-request').last().waitFor();await page.waitForTimeout(1600);await page.screenshot({path:'artifacts/approval-desk-preview.png'});console.log('Live approval desk loaded with '+await page.locator('.office-request').count()+' actionable files');}finally{await browser.close()}
