import type { Instrumentation } from "next";

import { createListeningDetailDiagnostics } from "@/lib/listening-review/detail-diagnostics";

export const onRequestError: Instrumentation.onRequestError = (_error, _request, context) => {
  if (context.routerKind !== "App Router"
    || context.routeType !== "render"
    || context.routePath !== "/admin/listening-review/[sessionId]") return;
  // Next invokes this after a render error. It has a fresh suffix because the
  // page's pre-return trace is not guaranteed to survive the RSC renderer.
  const diagnostics = createListeningDetailDiagnostics();
  if (context.renderSource === "react-server-components-payload") {
    diagnostics.failure("DETAIL_RSC_SERIALIZATION", "RSC_SERIALIZATION_FAILED");
  } else {
    diagnostics.failure("DETAIL_RSC_RENDER", "RSC_RENDER_FAILED");
  }
};
