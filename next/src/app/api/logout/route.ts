import { logout } from "../_lib/passkey";

export const POST = (request: Request) => logout(request);
