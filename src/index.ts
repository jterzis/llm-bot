import { makeTownsBot } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import { contextMap, addContext } from "./contextCache";
import {
  getOpenAIClient,
  setChannelAPIKey,
  removeChannelAPIKey,
  isValidAPIKeyFormat,
  hasCustomKey,
  getMaskedKey,
} from "./apiKeyManager";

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
      "• `/time` - Get the current time\n" +
      "• `/chatgpt` - Chat with ChatGPT 5 using web search\n\n" +
      "**API Key Management:**\n\n" +
      "• `/set_openai_key <key>` - Set a custom OpenAI API key for this channel\n" +
      "• `/clear_openai_key` - Remove custom key and use default\n" +
      "• `/show_openai_key` - Check if this channel has a custom key\n\n" +
      "**Message Triggers:**\n\n" +
      "• Mention me - I'll respond\n" +
      "• React with 👋 - I'll wave back\n" +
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

    // Check if API key is available (default or custom)
    if (!process.env.OPENAI_API_KEY && !hasCustomKey(channelId)) {
      await handler.sendMessage(
        channelId,
        "❌ No OpenAI API key configured. Please set one using `/set_openai_key <your-api-key>` or configure OPENAI_API_KEY in environment variables."
      );
      return;
    }

    // Store the input message in context map for potential follow-up replies
    addContext(eventId, input);

    try {
      const response = await getOpenAIClient(channelId).responses.create({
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
    } catch (error: any) {
      console.error("OpenAI API error:", error);
      if (error?.status === 401) {
        await handler.sendMessage(
          channelId,
          "❌ Invalid OpenAI API key. Please update it using `/set_openai_key <your-api-key>`"
        );
      } else {
        await handler.sendMessage(
          channelId,
          `❌ Error calling OpenAI API: ${error?.message || "Unknown error"}`
        );
      }
    }
  }
);

bot.onSlashCommand("time", async (handler, { channelId }) => {
  const currentTime = new Date().toLocaleString();
  await handler.sendMessage(channelId, `Current time: ${currentTime} ⏰`);
});

bot.onSlashCommand("set_openai_key", async (handler, { args, channelId }) => {
  const apiKey = args[0];

  if (!apiKey) {
    await handler.sendMessage(
      channelId,
      "Usage: `/set_openai_key <your-api-key>`"
    );
    return;
  }

  if (!isValidAPIKeyFormat(apiKey)) {
    await handler.sendMessage(
      channelId,
      "❌ Invalid API key format. Keys should start with 'sk-'."
    );
    return;
  }

  setChannelAPIKey(channelId, apiKey);
  const masked = getMaskedKey(apiKey);
  await handler.sendMessage(
    channelId,
    `✅ Custom OpenAI API key set for this channel: ${masked}`
  );
});

bot.onSlashCommand(
  "clear_openai_key",
  async (handler, { channelId }) => {
    const existed = removeChannelAPIKey(channelId);

    if (existed) {
      await handler.sendMessage(
        channelId,
        "✅ Removed custom API key. Now using default key."
      );
    } else {
      await handler.sendMessage(
        channelId,
        "ℹ️ No custom API key was set for this channel."
      );
    }
  }
);

bot.onSlashCommand("show_openai_key", async (handler, { channelId }) => {
  if (hasCustomKey(channelId)) {
    await handler.sendMessage(
      channelId,
      "✅ This channel has a custom OpenAI API key configured."
    );
  } else {
    await handler.sendMessage(
      channelId,
      "ℹ️ This channel is using the default OpenAI API key."
    );
  }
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

        // Check if API key is available
        if (!process.env.OPENAI_API_KEY && !hasCustomKey(channelId)) {
          await handler.sendMessage(
            channelId,
            "❌ No OpenAI API key configured. Please set one using `/set_openai_key <your-api-key>`"
          );
          return;
        }

        try {
          // Call GPT-5 with web search and compound context
          const response = await getOpenAIClient(channelId).responses.create({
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
        } catch (error: any) {
          console.error("OpenAI API error:", error);
          if (error?.status === 401) {
            await handler.sendMessage(
              channelId,
              "❌ Invalid OpenAI API key. Please update it using `/set_openai_key <your-api-key>`"
            );
          } else {
            await handler.sendMessage(
              channelId,
              `❌ Error calling OpenAI API: ${error?.message || "Unknown error"}`
            );
          }
        }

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
