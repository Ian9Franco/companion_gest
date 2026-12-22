import { describe, expect, it } from "vitest";
import { extractMessageTemplate } from "@/lib/meta/structureGraph";

describe("extractMessageTemplate", () => {
  it("extracts from link_data.call_to_action.value.page_welcome_message JSON string", () => {
    const result = extractMessageTemplate({
      object_story_spec: {
        link_data: {
          call_to_action: {
            type: "SEND_MESSAGE",
            value: {
              app_destination: "INSTAGRAM_DIRECT",
              page_welcome_message: JSON.stringify({
                welcome_message_template_name: "Saludo IG",
                welcome_message_flow_id: "flow-123",
                text: "¡Hola! ¿En qué te ayudamos?",
                ice_breakers: [{ title: "Ver precios" }, { question: "Hacer pedido" }],
              }),
            },
          },
        },
      },
    } as never);

    expect(result).toEqual({
      name: "Saludo IG",
      id: "flow-123",
      text: "¡Hola! ¿En qué te ayudamos?",
      iceBreakers: ["Ver precios", "Hacer pedido"],
      source: "instagram",
    });
  });

  it("extracts from child_attachments[].call_to_action.value.page_welcome_message", () => {
    const result = extractMessageTemplate({
      object_story_spec: {
        link_data: {
          child_attachments: [
            {
              call_to_action: {
                type: "WHATSAPP_MESSAGE",
                value: {
                  whatsapp_number: "5491100000000",
                  page_welcome_message: JSON.stringify({
                    text: "Hola desde carrusel",
                    quick_replies: [{ title: "Quiero info" }],
                  }),
                },
              },
            },
          ],
        },
      },
    } as never);

    expect(result).toEqual({
      text: "Hola desde carrusel",
      iceBreakers: ["Quiero info"],
      source: "whatsapp",
    });
  });

  it("extracts from asset_feed_spec.call_to_actions[].value.page_welcome_message", () => {
    const result = extractMessageTemplate({
      asset_feed_spec: {
        call_to_actions: [
          {
            type: "SEND_MESSAGE",
            value: {
              page_welcome_message: JSON.stringify({
                messenger_welcome_message: JSON.stringify({
                  text: "Hola Advantage+",
                  ice_breakers: ["Envíos"],
                }),
              }),
            },
          },
        ],
      },
    } as never);

    expect(result).toEqual({
      text: "Hola Advantage+",
      iceBreakers: ["Envíos"],
    });
  });

  it("extracts welcome_message_flow_id and name from asset_feed_spec.additional_data", () => {
    const result = extractMessageTemplate({
      asset_feed_spec: {
        additional_data: {
          welcome_message_flow_id: "flow-999",
          welcome_message_template_name: "Plantilla guardada",
        },
      },
    } as never);

    expect(result).toEqual({
      id: "flow-999",
      name: "Plantilla guardada",
    });
  });
});
