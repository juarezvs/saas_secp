import { NextResponse } from "next/server";
import { adminOperation, adminOperationSchema } from "@/modules/face-mobile/application/admin";
import { FaceMobileError } from "@/modules/face-mobile/application/access";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";

export async function POST(request: Request) {
  // Same-origin only: cookie authentication must not allow cross-site administrative writes.
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN_REJECTED" }, { status: 403 });
  if (Number(request.headers.get("content-length") ?? 0) > 100000) return NextResponse.json({ error: "BODY_TOO_LARGE" }, { status: 413 });
  try {
    const data = adminOperationSchema.safeParse(await readLimitedJson(request, 100000));
    if (!data.success) return NextResponse.json({ error: "INVALID_OPERATION" }, { status: 422 });
    return NextResponse.json(await adminOperation(data.data), { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : "OPERATION_FAILED" }, { status: e instanceof FaceMobileError ? e.status : 500 }); }
}
