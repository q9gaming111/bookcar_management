import { handleGeoPlaceRequest } from "../../server/geo-proxy.js";

export default {
  async fetch(request: Request): Promise<Response> {
    return handleGeoPlaceRequest(request);
  }
};
