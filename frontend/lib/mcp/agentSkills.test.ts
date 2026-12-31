import { describe, expect, it } from "vitest";
import { MCP_TOOLS } from "./toolDefinitions";
import {
  MCP_AGENT_SKILLS,
  buildMcpPromptMessages,
  buildMcpServerInstructions,
  formatSkillMarkdown,
  getMcpSkillById,
  getMcpSkillResourceUri,
} from "./agentSkills";

describe("MCP agentSkills catalog", () => {
  const toolNames = new Set(MCP_TOOLS.map((t) => t.name));

  it("has unique IDs and references only real MCP tools", () => {
    const ids = new Set<string>();
    expect(MCP_AGENT_SKILLS.length).toBeGreaterThanOrEqual(12);

    for (const skill of MCP_AGENT_SKILLS) {
      expect(ids.has(skill.id)).toBe(false);
      ids.add(skill.id);
      expect(skill.name.length).toBeGreaterThan(2);
      expect(skill.description.length).toBeGreaterThan(10);
      expect(skill.tools.length).toBeGreaterThan(0);
      for (const tool of skill.tools) {
        expect(toolNames.has(tool)).toBe(true);
      }
    }
  });

  it("formats markdown resources and prompt messages with runtime context", () => {
    const skill = getMcpSkillById("roas-ecommerce-estimator");
    expect(skill).not.toBeNull();
    expect(getMcpSkillResourceUri(skill!.id)).toBe("companion://skills/roas-ecommerce-estimator");

    const md = formatSkillMarkdown(skill!);
    expect(md).toContain("name: roas-ecommerce-estimator");
    expect(md).toContain("estimate_client_ecommerce_ticket");

    const msgs = buildMcpPromptMessages(skill!, { clientName: "Damilán" });
    expect(msgs[0]?.content.text).toContain("clientName: Damilán");
  });

  it("builds default server instructions listing available skills and new diff rules", () => {
    const instructions = buildMcpServerInstructions({
      keyId: "k1",
      userId: "u1",
      ownerName: "Ian",
      flavorId: "fanger",
      agentLabel: "Antigravity",
      authorBadge: "Ian · Agente (Antigravity)",
      isFlavorAdmin: false,
      scopes: ["clients:read"],
    });
    expect(instructions).toContain("update_client_dossier_field");
    expect(instructions).not.toContain("log_client_change");
    expect(instructions).toContain("client-audit-360");
    expect(instructions).toContain("roas-ecommerce-estimator");
  });
});
