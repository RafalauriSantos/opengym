import { logoutAll } from "../../_lib/passkey";

export const POST = (request: Request) => logoutAll(request);
