import type { PlainMessage, SlashCommand } from "@towns-protocol/proto";

const commands = [
  {
    name: "help",
    description: "Get help with bot commands",
  },
  {
    name: "time",
    description: "Get the current time",
  },
  {
    name: "chatgpt",
    description: "Chat with ChatGPT 5 using web search",
  },
] as const satisfies PlainMessage<SlashCommand>[];

export default commands;
