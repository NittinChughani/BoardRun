// Preserve production CSP: use automation function evaluation instead of in-page eval.
export async function waitForCondition(page,predicate,arg,options={}){
 const deadline=Date.now()+(options.timeout??30000);
 while(Date.now()<deadline){
  if(await page.evaluate(predicate,arg))return;
  await new Promise(resolve=>setTimeout(resolve,35));
 }
 throw Error("Condition timed out: "+String(predicate).slice(0,300));
}
