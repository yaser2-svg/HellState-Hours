import {
    Client,
    GatewayIntentBits,
    EmbedBuilder,
    REST,
    Routes,
    SlashCommandBuilder
} from 'discord.js';

import dotenv from 'dotenv';
import fs from 'fs';

dotenv.config();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates
    ]
});

const DATA_FILE = './data.json';

let data = {};
let joins = {};
let leaderboardMessageId = null;

if (fs.existsSync(DATA_FILE)) {
    data = JSON.parse(fs.readFileSync(DATA_FILE));
}

function saveData() {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

const voiceChannels = process.env.VOICE_CHANNELS.split(',');

client.on('voiceStateUpdate', (oldState, newState) => {

    const member = newState.member || oldState.member;
    if (!member || member.user.bot) return;

    const userId = member.id;

    const staffRole = process.env.STAFF_ROLE;

if (!member.roles.cache.has(staffRole)) return;

    const oldChannel = oldState.channelId;
    const newChannel = newState.channelId;

    if (!data[userId]) {
        data[userId] = {
            seconds: 0,
            joins: 0,
            leaves: 0
        };
    }

    // دخول
    if (
        !oldChannel &&
        newChannel &&
        voiceChannels.includes(newChannel)
    ) {

        joins[userId] = Date.now();

        data[userId].joins++;

        saveData();
    }

    // خروج
    if (
        oldChannel &&
        !newChannel &&
        joins[userId]
    ) {

        const seconds = Math.floor(
            (Date.now() - joins[userId]) / 1000
        );

        data[userId].seconds += seconds;

        data[userId].leaves++;

        delete joins[userId];

        saveData();
    }

    // تغيير روم
    if (
        oldChannel &&
        newChannel &&
        oldChannel !== newChannel
    ) {

        // خرج من روم مراقب
        if (
            voiceChannels.includes(oldChannel) &&
            joins[userId]
        ) {

            const seconds = Math.floor(
                (Date.now() - joins[userId]) / 1000
            );

            data[userId].seconds += seconds;

            data[userId].leaves++;

            delete joins[userId];
        }

        // دخل روم مراقب
        if (voiceChannels.includes(newChannel)) {

            joins[userId] = Date.now();

            data[userId].joins++;
        }

        saveData();
    }
});

function formatTime(totalSeconds) {

    const hours = Math.floor(totalSeconds / 3600);

    const minutes = Math.floor(
        (totalSeconds % 3600) / 60
    );

    return `${hours}h ${minutes}m`;
}

async function sendLeaderboard() {

    const channel = await client.channels.fetch(
        process.env.LEADERBOARD_CHANNEL
    );

    if (!channel) return;

    const sorted = Object.entries(data || {})
        .sort((a, b) => b[1].seconds - a[1].seconds)
        .slice(0, 10);

    let description = '';

    for (let i = 0; i < sorted.length; i++) {

        const [userId, stats] = sorted[i];

        description +=
`#${i + 1} <@${userId}>
⏰ الساعات: ${formatTime(stats.seconds)}
📥 الدخول: ${stats.joins}
📤 الخروج: ${stats.leaves}

`;
    }

    if (!description) {
        description = 'لا يوجد بيانات حالياً';
    }

    const embed = new EmbedBuilder()
        .setColor('Blue')
        .setTitle('🏆 Voice Leaderboard')
        .setDescription(description)
        .setTimestamp();

    try {

        if (leaderboardMessageId) {

            const msg = await channel.messages.fetch(
                leaderboardMessageId
            );

            if (msg) {
                await msg.edit({
                    embeds: [embed]
                });

                return;
            }
        }

        const sent = await channel.send({
            embeds: [embed]
        });

        leaderboardMessageId = sent.id;

    } catch {

        const sent = await channel.send({
            embeds: [embed]
        });

        leaderboardMessageId = sent.id;
    }
}

client.once('ready', async () => {

    console.log(`${client.user.tag} ONLINE`);

   const commands = [

    new SlashCommandBuilder()
        .setName('leaderboard')
        .setDescription('عرض الليدر بورد')
        .toJSON(),

    new SlashCommandBuilder()
        .setName('resethours')
        .setDescription('تصفير الساعات')
        .toJSON()
];

    const rest = new REST({
        version: '10'
    }).setToken(process.env.TOKEN);

    await rest.put(
        Routes.applicationGuildCommands(
            process.env.CLIENT_ID,
            process.env.GUILD_ID
        ),
        { body: commands }
    );

    console.log('Commands Registered');

    await sendLeaderboard();

    setInterval(async () => {
        await sendLeaderboard();
    }, 60000);
});

client.on('interactionCreate', async interaction => {

    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'leaderboard') {

    await sendLeaderboard();

    interaction.reply({
        content: '✅ تم تحديث الليدر بورد',
        ephemeral: true
    });
}

if (interaction.commandName === 'resethours') {

    const channel = await client.channels.fetch(
        process.env.LEADERBOARD_CHANNEL
    );

    try {

        if (leaderboardMessageId) {

            const oldMsg = await channel.messages.fetch(
                leaderboardMessageId
            );

            if (oldMsg) {
                await oldMsg.delete();
            }
        }

    } catch {}

    data = {};

    leaderboardMessageId = null;

    saveData();

    await sendLeaderboard();

    interaction.reply({
        content: '✅ تم تصفير جميع الساعات وحذف الليدر بورد القديم',
        ephemeral: true
    });
}
});

client.login(process.env.TOKEN);

setInterval(async () => {
  const channel = client.channels.cache.get("1474842721280725092");

  if (!channel) return;

  let text = "🏆 Voice Leaderboard\n\n";

  const sorted = Object.entries(data)
    .sort((a, b) => b[1].seconds - a[1].seconds)
    .slice(0, 10);

  sorted.forEach(([id, info], index) => {
    const hours = Math.floor(info.seconds / 3600);
    const minutes = Math.floor((info.seconds % 3600) / 60);

    text += `#${index + 1} <@${id}>\n`;
    text += `⏰ ${hours}h ${minutes}m\n`;
    text += `📥 دخول: ${info.joins}\n`;
    text += `📤 خروج: ${info.leaves}\n\n`;
  });

  const messages = await channel.messages.fetch({ limit: 10 });
  const botMsg = messages.find(m => m.author.id === client.user.id);

  if (botMsg) {
    botMsg.edit(text);
  } else {
    channel.send(text);
  }
}, 60000);