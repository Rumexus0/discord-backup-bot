import { ChannelType, Collection, OverwriteType, PermissionsBitField, StickerFormatType, type Guild } from 'discord.js';

export interface MockGuildState {
  id: string;
  name: string;
  description: string | null;
  roles: Array<{
    id: string;
    name: string;
    color: number;
    hoist: boolean;
    position: number;
    rawPosition: number;
    permissions: bigint;
    managed: boolean;
    mentionable: boolean;
  }>;
  channels: Array<{
    id: string;
    name: string;
    type: ChannelType;
    parentId: string | null;
    position: number;
    rawPosition: number;
    topic?: string | null;
    nsfw?: boolean;
    rateLimitPerUser?: number;
    bitrate?: number;
    userLimit?: number;
    overwrites?: Array<{
      id: string;
      type: OverwriteType;
      allow: bigint;
      deny: bigint;
    }>;
  }>;
  messages: Record<
    string,
    Array<{
      id: string;
      channelId: string;
      content: string;
      authorId: string;
      authorTag: string;
      authorBot: boolean;
      createdTimestamp: number;
    }>
  >;
  emojis: Array<{ id: string; name: string; animated: boolean; url: string; roles: string[] }>;
  stickers: Array<{ id: string; name: string; description: string | null; tags: string; format: StickerFormatType; url: string }>;
  sentMessages: Array<{ channelId: string; content: string }>;
  deletedRoleIds: string[];
  deletedChannelIds: string[];
  editedGuildPayloads: unknown[];
}

export function createMockGuild(state: MockGuildState): Guild {
  const roleCollection = new Collection<string, unknown>();
  for (const r of state.roles) {
    const roleObj = {
      id: r.id,
      name: r.name,
      color: r.color,
      hoist: r.hoist,
      position: r.position,
      rawPosition: r.rawPosition,
      permissions: new PermissionsBitField(r.permissions),
      managed: r.managed,
      mentionable: r.mentionable,
      unicodeEmoji: null,
      icon: null,
      tags: r.managed ? { botId: '999999999999999999' } : null,
      edit: async (patch: Partial<typeof r> & { permissions?: bigint }) => {
        Object.assign(r, patch);
        return roleObj;
      },
      setPermissions: async (perms: bigint) => {
        r.permissions = perms;
        return roleObj;
      },
      delete: async () => {
        state.deletedRoleIds.push(r.id);
        roleCollection.delete(r.id);
      },
    };
    roleCollection.set(r.id, roleObj);
  }

  const channelCollection = new Collection<string, unknown>();
  const makeChannelObj = (c: MockGuildState['channels'][number]) => {
    const owCollection = new Collection<string, unknown>();
    for (const ow of c.overwrites ?? []) {
      owCollection.set(ow.id, {
        id: ow.id,
        type: ow.type,
        allow: new PermissionsBitField(ow.allow),
        deny: new PermissionsBitField(ow.deny),
      });
    }

    const isText =
      c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement;

    return {
      id: c.id,
      name: c.name,
      type: c.type,
      parentId: c.parentId,
      position: c.position,
      rawPosition: c.rawPosition,
      topic: c.topic ?? null,
      nsfw: c.nsfw ?? false,
      rateLimitPerUser: c.rateLimitPerUser ?? 0,
      bitrate: c.bitrate,
      userLimit: c.userLimit,
      flags: { bitfield: 0n },
      isThread: () => false,
      isTextBased: () => isText,
      permissionsFor: () =>
        new PermissionsBitField([
          PermissionsBitField.Flags.ViewChannel,
          PermissionsBitField.Flags.ReadMessageHistory,
          PermissionsBitField.Flags.SendMessages,
        ]),
      permissionOverwrites: {
        cache: owCollection,
        set: async (entries: unknown[]) => {
          c.overwrites = entries as MockGuildState['channels'][number]['overwrites'];
        },
      },
      messages: {
        fetch: async (opts: { limit: number; before?: string }) => {
          const list = [...(state.messages[c.id] ?? [])].sort(
            (a, b) => b.createdTimestamp - a.createdTimestamp,
          );
          const col = new Collection<string, unknown>();
          let started = !opts.before;
          for (const m of list) {
            if (!started) {
              if (m.id === opts.before) started = true;
              continue;
            }
            col.set(m.id, {
              id: m.id,
              channelId: m.channelId,
              content: m.content,
              author: { id: m.authorId, tag: m.authorTag, bot: m.authorBot },
              createdTimestamp: m.createdTimestamp,
              editedTimestamp: null,
              pinned: false,
              tts: false,
              embeds: [],
              attachments: new Collection(),
              stickers: new Collection(),
              components: [],
              reference: null,
            });
            if (col.size >= opts.limit) break;
          }
          return col;
        },
      },
      send: async (payload: { content?: string }) => {
        state.sentMessages.push({ channelId: c.id, content: payload.content ?? '' });
        return { id: `sent_${Date.now()}` };
      },
      threads: {
        create: async (opts: { name: string }) => {
          const id = `thr_${Date.now()}_${Math.random().toString(16).slice(2, 6)}`;
          return {
            id,
            name: opts.name,
            setLocked: async () => undefined,
            setArchived: async () => undefined,
          };
        },
      },
      delete: async () => {
        state.deletedChannelIds.push(c.id);
        channelCollection.delete(c.id);
      },
    };
  };

  for (const c of state.channels) {
    channelCollection.set(c.id, makeChannelObj(c));
  }

  const emojiCollection = new Collection<string, unknown>();
  for (const e of state.emojis) {
    emojiCollection.set(e.id, {
      id: e.id,
      name: e.name,
      animated: e.animated,
      available: true,
      managed: false,
      requiresColons: true,
      roles: { cache: new Collection(e.roles.map((rid) => [rid, { id: rid }])) },
      imageURL: () => e.url,
    });
  }

  const stickerCollection = new Collection<string, unknown>();
  for (const s of state.stickers) {
    stickerCollection.set(s.id, {
      id: s.id,
      name: s.name,
      description: s.description,
      tags: s.tags,
      format: s.format,
      available: true,
      url: s.url,
    });
  }

  let nextId = 100000000000000100n;
  const genId = () => {
    nextId += 1n;
    return nextId.toString();
  };

  const guild = {
    id: state.id,
    name: state.name,
    description: state.description,
    verificationLevel: 1,
    defaultMessageNotifications: 0,
    explicitContentFilter: 1,
    afkChannelId: null,
    afkTimeout: 300,
    systemChannelId: null,
    systemChannelFlags: { bitfield: 0n },
    rulesChannelId: null,
    publicUpdatesChannelId: null,
    safetyAlertsChannelId: null,
    preferredLocale: 'tr',
    nsfwLevel: 0,
    mfaLevel: 0,
    premiumTier: 0,
    premiumProgressBarEnabled: false,
    features: [],
    icon: null,
    banner: null,
    splash: null,
    discoverySplash: null,
    vanityURLCode: null,
    ownerId: '100000000000000001',
    memberCount: 10,
    iconURL: () => null,
    bannerURL: () => null,
    splashURL: () => null,
    discoverySplashURL: () => null,
    members: {
      me: {
        roles: { highest: { position: 100 } },
      },
    },
    edit: async (payload: unknown) => {
      state.editedGuildPayloads.push(payload);
      return guild;
    },
    roles: {
      everyone: roleCollection.get(state.id),
      fetch: async () => roleCollection,
      create: async (opts: {
        name: string;
        color?: number;
        hoist?: boolean;
        mentionable?: boolean;
        permissions?: bigint;
      }) => {
        const id = genId();
        const r = {
          id,
          name: opts.name,
          color: opts.color ?? 0,
          hoist: opts.hoist ?? false,
          position: 1,
          rawPosition: 1,
          permissions: opts.permissions ?? 0n,
          managed: false,
          mentionable: opts.mentionable ?? false,
        };
        state.roles.push(r);
        const obj = {
          ...r,
          permissions: new PermissionsBitField(r.permissions),
          edit: async () => obj,
          delete: async () => {
            state.deletedRoleIds.push(id);
          },
        };
        roleCollection.set(id, obj);
        return obj;
      },
      setPositions: async () => roleCollection,
    },
    channels: {
      fetch: async (id?: string) => (id ? channelCollection.get(id) : channelCollection),
      fetchActiveThreads: async () => ({ threads: new Collection() }),
      create: async (opts: {
        name: string;
        type: ChannelType;
        parent?: string;
        position?: number;
        topic?: string;
        nsfw?: boolean;
        rateLimitPerUser?: number;
      }) => {
        const id = genId();
        const c = {
          id,
          name: opts.name,
          type: opts.type,
          parentId: opts.parent ?? null,
          position: opts.position ?? 0,
          rawPosition: opts.position ?? 0,
          topic: opts.topic ?? null,
          nsfw: opts.nsfw ?? false,
          rateLimitPerUser: opts.rateLimitPerUser ?? 0,
          overwrites: [],
        };
        state.channels.push(c);
        const obj = makeChannelObj(c);
        channelCollection.set(id, obj);
        return obj;
      },
    },
    emojis: {
      cache: emojiCollection,
      fetch: async () => emojiCollection,
      create: async (opts: { name: string }) => {
        const id = genId();
        const e = { id, name: opts.name, animated: false, url: 'https://example.com/e.png', roles: [] };
        state.emojis.push(e);
        emojiCollection.set(id, e);
        return e;
      },
    },
    stickers: {
      cache: stickerCollection,
      fetch: async () => stickerCollection,
      create: async (opts: { name: string; tags: string; description?: string }) => {
        const id = genId();
        const s = {
          id,
          name: opts.name,
          tags: opts.tags,
          description: opts.description ?? null,
          format: StickerFormatType.PNG,
          url: 'https://example.com/s.png',
        };
        state.stickers.push(s);
        stickerCollection.set(id, s);
        return s;
      },
    },
  };

  return guild as unknown as Guild;
}
