import type {BusinessConfig} from "./business.ts";
export const GOLD_GIFT="Gift a month of Gold";
export function giftCatalog(config:BusinessConfig,day:string):BusinessConfig {
  if(day.slice(5,7)!=="12" || !config.services["Gold Monthly"]?.enabled) return config;
  return {...config,services:{...config.services,[GOLD_GIFT]:{enabled:true,price:null}}};
}
export function giftMarkup(template:string,config:BusinessConfig) {
  const enabled=config.services[GOLD_GIFT]?.enabled;
  const banner='<aside class="gold-gift" aria-label="December gift requests"><div><h3>Gift a month of Gold</h3><p>Ask about one month of Inside &amp; Out care. Our team confirms gift pricing and pickup.</p></div><a class="text-link" href="/?service=Gift%20a%20month%20of%20Gold#request">Request a Gold gift</a></aside>';
  return template.replaceAll('<!--gold-gift-banner-->',enabled?banner:"").replace('<!--gold-gift-option-->',enabled?'<option value="Gift a month of Gold">Gift a month of Gold · request details</option>':"");
}
