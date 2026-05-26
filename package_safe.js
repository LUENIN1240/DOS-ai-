/**
 * DOS safe packaging guard.
 *
 * Local packaging is allowed only after the script proves that music/
 * is excluded and enough disk space is available.
 */
const { execSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MIN_FREE_GB = 50;
const DIST_DIR = path.join(__dirname, 'dist');
const FORBIDDEN_RESOURCE = /(^|[\\/])music([\\/]|$)|^music$/i;

function getFreeBytesOnWindowsDrive(driveLetter) {
    const output = execSync(
        `wmic logicaldisk where caption="${driveLetter}:" get freespace /value`,
        { encoding: 'utf8' }
    );
    const match = output.match(/FreeSpace=(\d+)/);
    if (!match) throw new Error(`无法读取 ${driveLetter}: 盘剩余空间`);
    return Number(match[1]);
}

function checkDiskSpace() {
    if (os.platform() !== 'win32') {
        console.log('非 Windows 环境，跳过 D: 盘空间检查');
        return;
    }

    const freeGB = getFreeBytesOnWindowsDrive('D') / 1024 / 1024 / 1024;
    console.log(`D: 盘剩余: ${freeGB.toFixed(1)}GB`);
    if (freeGB < MIN_FREE_GB) {
        throw new Error(`磁盘空间不足：需要 ${MIN_FREE_GB}GB，当前仅 ${freeGB.toFixed(1)}GB`);
    }
}

function cleanDist() {
    if (fs.existsSync(DIST_DIR)) {
        console.log('清理旧 dist/ ...');
        fs.rmSync(DIST_DIR, { recursive: true, force: true });
    }
}

function hasForbiddenMusicEntry(value) {
    if (typeof value === 'string') return FORBIDDEN_RESOURCE.test(value);
    if (value && typeof value === 'object') {
        return hasForbiddenMusicEntry(value.from) || hasForbiddenMusicEntry(value.to);
    }
    return false;
}

function verifyConfig() {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
    const files = pkg.build?.files || [];
    const extraResources = pkg.build?.extraResources || [];

    if (files.some(hasForbiddenMusicEntry)) {
        throw new Error('安全违规：build.files 包含 music 目录，禁止打包');
    }
    if (extraResources.some(hasForbiddenMusicEntry)) {
        throw new Error('安全违规：extraResources 包含 music 目录，禁止打包');
    }

    console.log('配置检查通过：安装包不包含 music/ 曲库');
}

function run() {
    console.log('===== DOS 安全打包检查 =====');
    verifyConfig();
    checkDiskSpace();
    cleanDist();

    console.log('开始安全打包（不包含 music/ 曲库）...');
    execSync('npx electron-builder --publish never', { cwd: __dirname, stdio: 'inherit' });
    console.log('打包完成，安装包位于 dist/');
}

try {
    run();
} catch (e) {
    console.error(`\n打包终止：${e.message}`);
    process.exit(1);
}
