import { makeTownsBot } from "@towns-protocol/bot";
import { Hono } from "hono";
import { logger } from "hono/logger";
import commands from "./commands";
import OpenAI from "openai";

const client = new OpenAI();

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
/*
bot.onSlashCommand("chat-gpt-5-mini", async (handler, { args, channelId }) => {
  const input = args.join(" ");
  const response = await client.responses.create({
    model: "gpt-5-mini",
    tools: [{ type: "web_search_preview_2025_03_11" }],
    input: input,
  });

  //console.log(response.output_text);
  await handler.sendMessage(channelId, response.output_text);
});
*/

bot.onSlashCommand("chatgpt", async (handler, { args, channelId }) => {
  const input = args.join(" ");
  const response = await client.responses.create({
    model: "gpt-5",
    tools: [{ type: "web_search_preview_2025_03_11" }],
    input: input,
  });

  console.log(response.output_text);
  await handler.sendMessage(channelId, response.output_text);
});

bot.onSlashCommand("time", async (handler, { channelId }) => {
  const currentTime = new Date().toLocaleString();
  await handler.sendMessage(channelId, `Current time: ${currentTime} ⏰`);
});

bot.onMessage(async (handler, { message, channelId, eventId, createdAt }) => {
  if (message.includes("yes") || message.includes("sure")) {
    console.log(message);
    const response = await client.responses.create({
      model: "gpt-5",
      tools: [{ type: "web_search_preview_2025_03_11" }],
      input: "yes",
    });
    await handler.sendMessage(channelId, response.output_text);
    return;
  }
  if (message.includes("?") && message.length > 1) {
    const response = await client.responses.create({
      model: "gpt-5",
      tools: [{ type: "web_search_preview_2025_03_11" }],
      input: message,
    });
    await handler.sendMessage(channelId, response.output_text);
    return;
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
});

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
