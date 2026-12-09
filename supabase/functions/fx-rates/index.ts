import { realOutboundDeps } from "../_shared/outbound.ts";
import { fxRates, realFxDeps } from "./handler.ts";

Deno.serve(fxRates(realFxDeps(realOutboundDeps())));
