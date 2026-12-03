import { loginVerify } from "../../_lib/passkey";

export const POST = (request: Request) => loginVerify(request);
