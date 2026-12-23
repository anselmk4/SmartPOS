import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { signCaptchaToken } from "@/lib/security/jwt";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limiter";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(`captcha:${ip}`, {
    limit: 30,
    windowMs: 60 * 1000,
    blockDurationMs: 5 * 60 * 1000,
  });

  if (!rate.success) {
    return NextResponse.json(
      { success: false, error: "Trop de demandes de captcha. Veuillez patienter." },
      { status: 429 }
    );
  }

  const ops: Array<"+" | "-" | "×"> = ["+", "-", "×"];
  const op = ops[crypto.randomInt(0, ops.length)];
  let num1 = 0;
  let num2 = 0;
  let expected = 0;

  if (op === "+") {
    num1 = crypto.randomInt(2, 14);
    num2 = crypto.randomInt(1, 10);
    expected = num1 + num2;
  } else if (op === "-") {
    num1 = crypto.randomInt(6, 21);
    num2 = crypto.randomInt(1, 6);
    expected = num1 - num2;
  } else {
    num1 = crypto.randomInt(2, 8);
    num2 = crypto.randomInt(2, 7);
    expected = num1 * num2;
  }

  const captchaToken = signCaptchaToken(expected, 600);

  return NextResponse.json({
    success: true,
    num1,
    num2,
    op,
    captchaToken,
  });
}
