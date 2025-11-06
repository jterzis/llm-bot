import { makeTownsBot } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import OpenAI from "openai";

const client = new OpenAI();

// Context storage for threaded conversations
const MAX_CONTEXT_ENTRIES = 10000;
const contextMap = new Map<string, string>();

// Helper function to add context with memory limits
function addContext(eventId: string, message: string) {
  // If we're at the limit, remove the oldest entry (first entry in the map)
  if (contextMap.size >= MAX_CONTEXT_ENTRIES) {
    const firstKey = contextMap.keys().next().value;
    if (firstKey) {
      contextMap.delete(firstKey);
    }
  }
  contextMap.set(eventId, message);
}

const bot = await makeTownsBot(
  process.env.APP_PRIVATE_DATA!,
  process.env.JWT_SECRET!,
  {
    commands,
  }
);

bot.onSlashCommand("help", async (handler, { channelId }) => {
  await handler.sendMessage(
    channelId,
    "**Available Commands:**\n\n" +
      "• `/help` - Show this help message\n" +
      "• `/time` - Get the current time\n\n" +
      "• `/chatgpt` - Chat with ChatGPT 5\n\n" +
      "**Message Triggers:**\n\n" +
      "• Mention me - I'll respond\n" +
      "• React with 👋 - I'll wave back" +
      '• Say "hello" - I\'ll greet you back\n' +
      '• Say "ping" - I\'ll show latency\n' +
      '• Say "react" - I\'ll add a reaction\n'
  );
});

bot.onSlashCommand(
  "chatgpt",
  async (handler, { args, channelId, eventId, threadId, replyId }) => {
    const input = args.join(" ");
    console.log(
      `${input}, eventId: ${eventId}, threadId: ${threadId}, replyId: ${replyId}`
    );

    // Store the input message in context map for potential follow-up replies
    addContext(eventId, input);

    const response = await client.responses.create({
      model: "gpt-5",
      tools: [{ type: "web_search_preview_2025_03_11" }],
      input: input,
    });

    console.log(response.output_text);
    const sentMessage = await handler.sendMessage(
      channelId,
      response.output_text
    );

    // Store the bot's response eventId so replies to the bot's message can find context
    addContext(sentMessage.eventId, input);
  }
);

bot.onSlashCommand("time", async (handler, { channelId }) => {
  const currentTime = new Date().toLocaleString();
  await handler.sendMessage(channelId, `Current time: ${currentTime} ⏰`);
});

bot.onMessage(
  async (
    handler,
    { message, channelId, eventId, createdAt, replyId, threadId }
  ) => {
    console.log(
      `${message}, eventId: ${eventId}, replyId: ${replyId}, threadId: ${threadId}`
    );
    // Check if this is a reply to a previous chatGPT message
    if (replyId) {
      const originalMessage = contextMap.get(replyId);
      if (originalMessage) {
        // Build compound context with original message and reply
        const compoundContext = `Previous: ${originalMessage}\n\nReply: ${message}`;
        console.log(`Using compound context for replyId ${replyId}`);

        // Call GPT-5 with web search and compound context
        const response = await client.responses.create({
          model: "gpt-5",
          tools: [{ type: "web_search_preview_2025_03_11" }],
          input: compoundContext,
        });

        const sentMessage = await handler.sendMessage(
          channelId,
          response.output_text
        );

        // Store bot's response eventId with the compound context
        // This allows replies to continue building conversation history
        addContext(sentMessage.eventId, compoundContext);

        // Also store the user's current message for reference
        addContext(eventId, message);

        return;
      }
    }

    if (message.includes("hello")) {
      await handler.sendMessage(channelId, "Hello there, friend! 👋");
      return;
    }
    if (message.includes("ping")) {
      const now = new Date();
      await handler.sendMessage(
        channelId,
        `Pong! 🏓 ${now.getTime() - createdAt.getTime()}ms`
      );
      return;
    }
    if (message.includes("react")) {
      await handler.sendReaction(channelId, eventId, "👍");
      return;
    }
  }
);

bot.onReaction(async (handler, { reaction, channelId }) => {
  if (reaction === "👋") {
    await handler.sendMessage(channelId, "I saw your wave! 👋");
  }
});
const { jwtMiddleware, handler } = bot.start();

const app = new Hono();
app.use(logger());
app.post("/webhook", jwtMiddleware, handler);

export default app;
