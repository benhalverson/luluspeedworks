import { createComponentImplementation } from "@a2ui/react/v0_9";
import { CommonSchemas } from "@a2ui/web_core/v0_9";
import { z } from "zod";
export const ColorOption = createComponentImplementation(
  {
    name: "ColorOption",
    schema: z.object({
      value: CommonSchemas.DynamicString,
      label: CommonSchemas.DynamicString,
    }),
  },
  ({ props }) => <option value={props.value}>{props.label}</option>,
);
