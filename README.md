# DOS

DOS is a local-first AI radio companion built with Electron. It reads your own local music library, shows lyrics, runs a desktop player, and lets an AI companion chat, recommend tracks, and control playback.

This repository contains the app shell and interaction system only.

It does not include:

- music files
- lyric files
- AI API keys
- private avatars or personal artwork
- build artifacts

Users provide their own local library and AI key.

## Features

- Electron desktop app with tray behavior
- Local Express server and WebSocket playback sync
- Local music scanning for `.flac`, `.mp3`, and `.wav`
- LRC lyric loading
- AI chat with local playback intent handling
- Commands like play, switch, recommend, pause, resume, next, and previous
- Optional private avatars via local files

## Requirements

- Windows
- Node.js
- A local music folder
- A DeepSeek API key

## Setup

Install dependencies:

```bash
npm install
```

Create a local `.env` file:

```bash
copy .env.example .env
```

Edit `.env`:

```env
DEEPSEEK_API_KEY=your_deepseek_api_key_here
DOS_MUSIC_DIR=D:\Music\DOS
```

Your music folder should contain audio files. Matching `.lrc` files are optional:

```text
D:\Music\DOS\
├── Artist - Song.flac
├── Artist - Song.lrc
└── ...
```

## Avatars

The open-source version does not include private avatar artwork.

For development, you can place your own files here:

```text
public/dos.jpg
public/ayase.jpg
```

These files are ignored by Git. If they are missing, the app falls back to simple text badges.

For packaged builds, use an external avatar folder:

```text
D:\DOS\avatars\
├── dos.jpg
└── user.jpg
```

Or set these variables in `.env`:

```env
DOS_AVATAR_DIR=D:\DOS\avatars
DOS_AVATAR=https://example.com/dos.png
DOS_USER_AVATAR=https://example.com/user.png
```

## Run

```bash
npm start
```

## Build

```bash
npm run build
```

The build script checks that `music/` is not packaged and verifies available disk space before running Electron Builder.

## Configuration

Environment variables:

```env
DEEPSEEK_API_KEY=your_deepseek_api_key_here
DOS_MUSIC_DIR=D:\Music\DOS
DOS_HOST=127.0.0.1
DOS_PORT=8080
DOS_PYTHON=python
```

## Security Notes

- Never commit `.env`.
- Never commit your music library.
- Never commit private avatars or artwork unless you intend to publish them.
- If an API key was ever committed or shared, rotate it immediately.

## License

MIT
