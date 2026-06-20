import { describe, expect, it } from "vitest";
import { detectContext } from "./detect.js";

describe("detectContext", () => {
  it("detects frontend from React TSX signals", () => {
    const { context } = detectContext([
      {
        path: "src/components/Button.tsx",
        content:
          'import React from "react";\nexport const Button = () => {\n  useEffect(() => {}, []);\n  return <div />;\n};',
      },
    ]);
    expect(context).toBe("frontend");
  });

  it("detects backend from NestJS controller/service signals", () => {
    const { context } = detectContext([
      {
        path: "src/users/users.controller.ts",
        content:
          "@Controller()\nexport class UsersController {\n  @Get()\n  findAll(req: Request) { return this.prisma.user.findMany(); }\n}",
      },
    ]);
    expect(context).toBe("backend");
  });

  it("detects full-stack when both frontend and backend signals are present", () => {
    const { context } = detectContext([
      { path: "app/page.tsx", content: 'import React from "react"; export default () => <div/>;' },
      {
        path: "app/api/users/route.ts",
        content:
          "@Controller() export class C { @Get() f(req: Request){ return prisma.user.findMany(); } }",
      },
    ]);
    expect(context).toBe("fullstack");
  });

  it("detects CLI from argv/commander signals", () => {
    const { context } = detectContext([
      {
        path: "src/cli.ts",
        content: 'import { program } from "commander";\nprocess.argv;\nprocess.exit(0);',
      },
    ]);
    expect(context).toBe("cli");
  });

  it("returns an emphasis string for the detected context", () => {
    const result = detectContext([{ path: "index.ts", content: "export * from './a';" }]);
    expect(result.emphasis).toBeTypeOf("string");
    expect(result.emphasis.length).toBeGreaterThan(0);
  });
});
