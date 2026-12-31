import { describe, expect, it } from "vitest";
import {
  buildBashNodeMergeCommand,
  buildMcpConfigJson,
  buildMcpEntrySnippet,
  buildMcpServerKey,
  buildPowerShellMergeCommand,
} from "./configSnippets";

describe("MCP configSnippets", () => {
  it("builds unique flavor-scoped server keys", () => {
    expect(buildMcpServerKey("palo-alto")).toBe("companion-palo-alto");
    expect(buildMcpServerKey("Fanger Design!")).toBe("companion-fanger-design");
    expect(buildMcpServerKey("")).toBe("companion-gest");
  });

  it("generates full JSON and inner entry snippet without mcpServers wrapper", () => {
    const key = buildMcpServerKey("palo-alto");
    const full = JSON.parse(buildMcpConfigJson("https://app.test/api/mcp", "cgm_abc", key));
    expect(full.mcpServers["companion-palo-alto"]).toEqual({
      url: "https://app.test/api/mcp",
      headers: { Authorization: "Bearer cgm_abc" },
    });

    const entry = buildMcpEntrySnippet("https://app.test/api/mcp", "cgm_abc", key);
    expect(entry).toContain('"companion-palo-alto": {');
    expect(entry).not.toContain('"mcpServers"');
  });

  it("generates safe single-line merge commands for PowerShell and Bash", () => {
    const ps = buildPowerShellMergeCommand(
      '"$env:USERPROFILE\\.gemini\\config\\mcp_config.json"',
      "https://app.test/api/mcp",
      "cgm_abc",
      "companion-palo-alto",
    );
    expect(ps).toContain("Add-Member -NotePropertyName 'companion-palo-alto'");
    expect(ps).toContain("ConvertTo-Json -Depth 10");

    const sh = buildBashNodeMergeCommand(
      ".cursor/mcp.json",
      "https://app.test/api/mcp",
      "cgm_abc",
      "companion-fanger",
    );
    expect(sh).toContain("c.mcpServers[\"companion-fanger\"]=");
    expect(sh).toContain("JSON.stringify(c,null,2)");
  });
});
