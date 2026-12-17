node_modules/.bin/esbuild server.js --target=es2022 --bundle --format=esm --loader:.html=text --loader:.xlsx=binary --loader:.min.js=text --loader:.js=js --outfile=dist/server/index.js
