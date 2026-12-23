import { definePterodactylExtension } from '@pterodactyl/sdk';
import SftpDetails from './SftpDetails';
import { buildConfig, setConfig } from './config';

export default definePterodactylExtension({
    setup({ config, views }) {
        setConfig(buildConfig(config ?? {}));
        views.override('server.sftp', SftpDetails);
    },
});
