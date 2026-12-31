import { describe, expect, it } from "vitest";
import {
  classifyCopyTarget,
  detectDeviceType,
  extractReferrerHost,
} from "./interactionHelpers";

describe("activity interactionHelpers", () => {
  it("extracts referrer hostname safely", () => {
    expect(extractReferrerHost("")).toBe("direct");
    expect(extractReferrerHost("https://www.google.com/search?q=companion")).toBe("google.com");
    expect(extractReferrerHost("not-a-url")).toBe("direct");
  });

  it("classifies device types cleanly", () => {
    expect(detectDeviceType(390)).toBe("mobile");
    expect(detectDeviceType(820)).toBe("tablet");
    expect(detectDeviceType(1440)).toBe("desktop");
  });

  it("classifies copy target without returning copied content", () => {
    const unc = classifyCopyTarget("\\\\Servidor\\Clientes\\Damilan", null);
    expect(unc).toEqual({ target: "unc_path", length: 27 });

    const generic = classifyCopyTarget("secreto-super-privado", null);
    expect(generic).toEqual({ target: "generic", length: 21 });
    expect(JSON.stringify(generic)).not.toContain("secreto");
  });
});
