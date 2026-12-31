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
      { replacePrefix: "cgm_old123…", replaceLegacyKey: true },
    );
    expect(ps).toContain("Add-Member -NotePropertyName 'companion-palo-alto'");
    expect(ps).toContain("UTF8Encoding");
    expect(ps).toContain("Bearer cgm_old123");
    expect(ps).toContain("companion-gest");

    const sh = buildBashNodeMergeCommand(
      ".cursor/mcp.json",
      "https://app.test/api/mcp",
      "cgm_abc",
      "companion-fanger",
      { replacePrefix: "cgm_old999…", replaceLegacyKey: true },
    );
    expect(sh).toContain('s["companion-fanger"]=');
    expect(sh).toContain("Bearer cgm_old999");
    expect(sh).toContain("companion-gest");
    expect(sh).toContain("JSON.stringify(c,null,2)");
  });
});
