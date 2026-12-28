import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  MessageFlags,
  type ChatInputCommandInteraction,
  type ContainerBuilder,
} from 'discord.js';
import { CONFIRMATION_TIMEOUT_MS, EMBED_COLORS, type SupportedLanguage } from '../config/constants.js';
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
import { buildNoticeCard, buildV2Card, EMOJI, v2Reply } from '../utils/ui.js';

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
  card: { accentColor?: number; title: string; subtitle: string; details?: string },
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

  const container: ContainerBuilder = buildV2Card({
    accentColor: card.accentColor ?? EMBED_COLORS.WARNING,
    title: card.title,
    subtitle: card.subtitle,
    sections: card.details ? [{ body: card.details }] : undefined,
    actionRow: row,
  });

  const message = await interaction.editReply(v2Reply(container));

  try {
    const clicked = await message.awaitMessageComponent({
      componentType: ComponentType.Button,
      time: CONFIRMATION_TIMEOUT_MS,
      filter: (btn) =>
        btn.user.id === interaction.user.id &&
        (btn.customId === confirmId || btn.customId === cancelId),
    });

    await clicked.deferUpdate();
    return clicked.customId === confirmId;
  } catch {
    const timeoutCard = buildNoticeCard(
      'warning',
      i18n.t(lang, 'common.confirmationTimeout'),
      `${EMOJI.warn} ${i18n.t(lang, 'common.operationCancelled')}`,
    );
    await interaction.editReply({
      content: null,
      embeds: [],
      components: [timeoutCard],
      flags: MessageFlags.IsComponentsV2,
    });
    return false;
  }
}
