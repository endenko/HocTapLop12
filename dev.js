'use strict';
process.loadEnvFile('.env');
process.env.LOCAL_DEV = '1';
process.env.PORT ||= '3000';
require('./server').start();
