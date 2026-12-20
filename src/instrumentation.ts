import type { Instrumentation } from "next";
import { captureException } from "@/lib/monitoring/sentry";

export async function register() {
  // Next.js 15 sunucu başlangıç kancası (Edge & Node.js runtime)
  // İzleme DSN'i yapılandırıldığında onRequestError üzerinden otomatik Sentry raporlaması aktiftir.
}

export const onRequestError: Instrumentation.onRequestError = async (
  err,
  request,
  context,
) => {
  const runtime =
    process.env.NEXT_RUNTIME === "edge" ? "edge" : "nodejs";

  await captureException(err, {
    runtime,
    route: context.routePath || request.path,
    tags: {
      routerKind: context.routerKind,
      routeType: context.routeType,
      method: request.method,
    },
    extra: {
      revalidateReason: context.revalidateReason,
      renderSource: context.renderSource,
    },
  });
};
