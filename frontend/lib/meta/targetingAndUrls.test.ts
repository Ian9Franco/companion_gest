import { describe, expect, it } from "vitest";
import {
  extractCreativeDestinationUrls,
  extractCreativeUrlTags,
  extractGeoTargeting,
  formatGeoTargetingSummary,
} from "@/lib/meta/targetingAndUrls";
import {
  extractCreativeCopy,
  summarizeTargeting,
} from "@/lib/meta/structureGraph";

describe("Meta geo targeting extraction & summary", () => {
  it("extracts included/excluded regions, cities, countries, zips and custom locations", () => {
    const raw = {
      age_min: 21,
      age_max: 65,
      genders: [1, 2],
      geo_locations: {
        countries: ["AR"],
        regions: [
          { key: "13", name: "Buenos Aires" },
          { key: "14", name: "Ciudad Autónoma de Buenos Aires" },
          { key: "14", name: "Ciudad Autónoma de Buenos Aires" },
        ],
        cities: [{ key: "c1", name: "Córdoba", radius: 25, distance_unit: "kilometer" }],
        zips: [{ key: "AR:1425", name: "1425" }],
        custom_locations: [
          { name: "Local Palermo", latitude: -34.58, longitude: -58.42, radius: 3, distance_unit: "kilometer" },
        ],
        location_types: ["home", "recent"],
      },
      excluded_geo_locations: {
        regions: [{ name: "Neuquén" }, { name: "Santa Cruz" }],
        cities: [{ name: "Ushuaia" }],
      },
    };

    const geo = extractGeoTargeting(raw);
    expect(geo).toEqual({
      ageMin: 21,
      ageMax: 65,
      genders: [1, 2],
      included: {
        countries: ["AR"],
        regions: ["Buenos Aires", "Ciudad Autónoma de Buenos Aires"],
        cities: ["Córdoba (+25 kilometer)"],
        zips: ["1425"],
        customLocations: [
          {
            name: "Local Palermo",
            latitude: -34.58,
            longitude: -58.42,
            radius: 3,
            distanceUnit: "kilometer",
          },
        ],
        locationTypes: ["home", "recent"],
      },
      excluded: {
        regions: ["Neuquén", "Santa Cruz"],
        cities: ["Ushuaia"],
      },
    });

    const summary = formatGeoTargetingSummary(raw);
    expect(summary).toContain("21-65 años");
    expect(summary).toContain("Incl: Córdoba (+25 kilometer), Buenos Aires, Ciudad Autónoma de Buenos Aires, Local Palermo (+1)");
    expect(summary).toContain("Excl: Ushuaia, Neuquén, Santa Cruz");
    expect(summarizeTargeting(raw)).toBe(summary);
  });

  it("falls back to countries when no finer geo granularity is present", () => {
    expect(
      formatGeoTargetingSummary({
        age_min: 18,
        age_max: 45,
        geo_locations: { countries: ["AR", "UY"] },
      }),
    ).toBe("18-45 años · Incl: AR, UY");
    expect(extractGeoTargeting(undefined)).toBeUndefined();
    expect(extractGeoTargeting({})).toBeUndefined();
  });
});

describe("Meta creative destination URL & UTM extraction", () => {
  it("reads video_data.call_to_action.value.link when link_data.link is absent", () => {
    const urls = extractCreativeDestinationUrls({
      object_story_spec: {
        video_data: {
          title: "Mayoristas",
          call_to_action: {
            type: "LEARN_MORE",
            value: { link: "https://www.electrichogar.ar/clientes-mayoristas/" },
          },
        },
      },
    });
    expect(urls).toEqual(["https://www.electrichogar.ar/clientes-mayoristas/"]);
  });

  it("reads asset_feed_spec (including stringified JSON) and ignores display_url / non-http values", () => {
    const urls = extractCreativeDestinationUrls({
      asset_feed_spec: JSON.stringify({
        link_urls: [
          {
            website_url: "https://www.electrichogar.ar/clientes-mayoristas/",
            display_url: "https://electrichogar.ar",
          },
          {
            website_url: "https://www.electrichogar.ar/ofertas",
          },
          {
            website_url: "javascript:alert(1)",
          },
        ],
        call_to_actions: [
          { value: { link: "https://www.electrichogar.ar/clientes-mayoristas/" } },
          { value: { link: "https://api.whatsapp.com/send?phone=5491100000000" } },
        ],
      }),
    });

    expect(urls).toEqual([
      "https://www.electrichogar.ar/clientes-mayoristas/",
      "https://www.electrichogar.ar/ofertas",
      "https://api.whatsapp.com/send?phone=5491100000000",
    ]);
  });

  it("reads carousel child_attachments, template_data and url_tags via extractCreativeCopy", () => {
    const copy = extractCreativeCopy({
      url_tags: "utm_source=meta&utm_medium=cpc&utm_campaign=mayoristas",
      object_story_spec: {
        link_data: {
          message: "Comprá por mayor",
          name: "Electric Hogar Mayoristas",
          child_attachments: [
            { link: "https://www.electrichogar.ar/clientes-mayoristas/" },
            { call_to_action: { value: { link: "https://www.electrichogar.ar/catalogo/" } } },
          ],
        },
      },
    });

    expect(copy.url).toBe("https://www.electrichogar.ar/clientes-mayoristas/");
    expect(copy.destinationUrls).toEqual([
      "https://www.electrichogar.ar/clientes-mayoristas/",
      "https://www.electrichogar.ar/catalogo/",
    ]);
    expect(copy.urlTags).toBe("utm_source=meta&utm_medium=cpc&utm_campaign=mayoristas");
    expect(extractCreativeUrlTags({ url_tags: "  utm_source=ig  " })).toBe("utm_source=ig");
  });
});
