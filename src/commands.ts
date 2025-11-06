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
  {
    name: "set_openai_key",
    description: "Set a custom OpenAI API key for this channel",
  },
  {
    name: "clear_openai_key",
    description: "Remove custom API key and use default",
  },
  {
    name: "show_openai_key",
    description: "Check if this channel has a custom API key",
  },
] as const satisfies PlainMessage<SlashCommand>[];

export default commands;
