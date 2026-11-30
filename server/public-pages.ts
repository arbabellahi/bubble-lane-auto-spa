import home from "../site/index.html?raw";
import privacy from "../site/privacy.html?raw";
import expressWash from "../site/express-wash/index.html?raw";
import insideOutCarWash from "../site/inside-out-car-wash/index.html?raw";
import autoDetailing from "../site/auto-detailing/index.html?raw";
import ceramicCoating from "../site/ceramic-coating/index.html?raw";
import windowTint from "../site/window-tint/index.html?raw";
import engineWash from "../site/engine-wash/index.html?raw";
import memberships from "../site/memberships/index.html?raw";
import dealers from "../site/dealers/index.html?raw";
import headlightRestoration from "../site/headlight-restoration/index.html?raw";
export const publicPages:Record<string,string> = {
  "/":home,"/privacy":privacy,
  "/express-wash/":expressWash,
  "/inside-out-car-wash/":insideOutCarWash,
  "/auto-detailing/":autoDetailing,
  "/ceramic-coating/":ceramicCoating,
  "/window-tint/":windowTint,
  "/engine-wash/":engineWash,
  "/memberships/":memberships,
  "/dealers/":dealers,
  "/headlight-restoration/":headlightRestoration,
};
