import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  type ChatInputCommandInteraction,
  type EmbedBuilder,
} from 'discord.js';
import { CONFIRMATION_TIMEOUT_MS, type SupportedLanguage } from '../config/constants.js';
import type { AppConfig } from '../config/environment.js';
import type { BackupComparator } from '../core/BackupComparator.js';
import type { BackupManager } from '../core/BackupManager.js';
import type { BackupValidator } from '../core/BackupValidator.js';
import type { RestoreManager } from '../core/RestoreManager.js';
import type { BackupRepository } from '../database/repositories/BackupRepository.js';
import type { GuildSettingsRepository } from '../database/repositories/GuildSettingsRepository.js';
import type { ScheduleRepository } from '../database/repositories/ScheduleRepository.js';
import type { I18nService } from '../services/I18nService.js';
import type { LoggingService } from '../services/LoggingService.js';
import type { PermissionService } from '../services/PermissionService.js';

export interface CommandContext {
  config: AppConfig;
  i18n: I18nService;
  logger: LoggingService;
  permissions: PermissionService;
  backupRepo: BackupRepository;
  settingsRepo: GuildSettingsRepository;
  scheduleRepo: ScheduleRepository;
  backupManager: BackupManager;
  restoreManager: RestoreManager;
  validator: BackupValidator;
  comparator: BackupComparator;
}

export async function askConfirmation(
  interaction: ChatInputCommandInteraction,
  embed: EmbedBuilder,
  i18n: I18nService,
  lang: SupportedLanguage,
): Promise<boolean> {
  const confirmId = `confirm_${interaction.id}`;
  const cancelId = `cancel_${interaction.id}`;

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmId)
      .setLabel(i18n.t(lang, 'common.confirm'))
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(cancelId)
      .setLabel(i18n.t(lang, 'common.cancel'))
      .setStyle(ButtonStyle.Secondary),
  );

  const message = await interaction.editReply({
    embeds: [embed],
    components: [row],
  });

  try {
    const clicked = await message.awaitMessageComponent({
      componentType: ComponentType.Button,
      time: CONFIRMATION_TIMEOUT_MS,
      filter: (btn) => btn.user.id === interaction.user.id && (btn.customId === confirmId || btn.customId === cancelId),
    });

    await clicked.deferUpdate();
    await interaction.editReply({ components: [] });
    return clicked.customId === confirmId;
  } catch {
    await interaction.editReply({
      content: i18n.t(lang, 'common.confirmationTimeout'),
      embeds: [],
      components: [],
    });
    return false;
  }
}
