window.addEventListener("load", () => {
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) {
    document.getElementById("swagger-ui").textContent = "The API explorer is restricted to local demonstrations.";
    return;
  }
  SwaggerUIBundle({
    url: "./openapi.json",
    dom_id: "#swagger-ui",
    presets: [SwaggerUIBundle.presets.apis],
    layout: "BaseLayout",
    validatorUrl: null,
    persistAuthorization: false,
    withCredentials: true,
    queryConfigEnabled: false,
    docExpansion: "list",
    supportedSubmitMethods: ["get", "post", "put", "patch"],
    requestInterceptor: request => {
      const target = new URL(request.url, location.href);
      if (![location.origin, "http://127.0.0.1:5100", "http://localhost:8180"].includes(target.origin)) {
        throw new Error("Only local MediCore endpoints are allowed");
      }
      return request;
    }
  });
});
