import { handleGeoAutocompleteRequest } from "../../server/geo-proxy.js";

export default {
  async fetch(request: Request): Promise<Response> {
    return handleGeoAutocompleteRequest(request);
  }
};
