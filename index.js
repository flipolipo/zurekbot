require("dotenv").config();

const fs = require("fs");
const {
    Client,
    GatewayIntentBits,
    AuditLogEvent,
    REST,
    Routes,
    SlashCommandBuilder,
} = require("discord.js");

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const CONQUISTOS_ID = process.env.CONQUISTOS_ID;

const DATA_FILE = "./data.json";

function loadData() {
    if (!fs.existsSync(DATA_FILE)) {
        return { conquistosKicks: 0 };
    }

    try {
        return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    } catch {
        return { conquistosKicks: 0 };
    }
}

function saveData(data) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

let data = loadData();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
    ],
});

const commands = [
    new SlashCommandBuilder()
        .setName("conquistos")
        .setDescription("Pokazuje, ile razy Conquistos został wyrzucony z serwera."),

    new SlashCommandBuilder()
        .setName("reset-conquistos")
        .setDescription("Resetuje licznik wyrzuceń Conquistosa."),
].map(command => command.toJSON());

async function registerCommands() {
    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: commands }
    );

    console.log("Komendy slash zostały zarejestrowane.");
}

client.once("ready", async () => {
    console.log(`Zalogowano jako ${client.user.tag}`);
    await registerCommands();
});

client.on("guildMemberRemove", async (member) => {
    if (member.id !== CONQUISTOS_ID) return;

    try {
        const auditLogs = await member.guild.fetchAuditLogs({
            type: AuditLogEvent.MemberKick,
            limit: 1,
        });

        const kickLog = auditLogs.entries.first();

        if (!kickLog) {
            console.log("Conquistos wyszedł, ale nie znaleziono kicka w audit logach.");
            return;
        }

        const { target, executor, createdTimestamp } = kickLog;

        const isConquistos = target?.id === CONQUISTOS_ID;
        const isRecent = Date.now() - createdTimestamp < 5000;

        if (isConquistos && isRecent) {
            data.conquistosKicks += 1;
            saveData(data);

            console.log(
                `Conquistos został wyrzucony. Licznik: ${data.conquistosKicks}. Wyrzucił: ${executor?.tag || "nieznany"}`
            );

            const logChannel = member.guild.systemChannel;

            if (logChannel) {
                logChannel.send(
                    `🦶 **Conquistos został wyrzucony z serwera po raz ${data.conquistosKicks}.**`
                );
            }
        } else {
            console.log("Conquistos opuścił serwer, ale to prawdopodobnie nie był kick.");
        }
    } catch (error) {
        console.error("Błąd podczas sprawdzania audit logów:", error);
    }
});

client.on("interactionCreate", async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === "conquistos") {
        await interaction.reply(
            `🦶 Conquistos został wyrzucony z serwera **${data.conquistosKicks}** razy.`
        );
    }

    if (interaction.commandName === "reset-conquistos") {
        data.conquistosKicks = 0;
        saveData(data);

        await interaction.reply("Licznik wyrzuceń Conquistosa został zresetowany.");
    }
});

client.login(TOKEN);