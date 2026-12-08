#!/bin/sh
# Run before each push: tags every CSS/JS link with a new version so phones never mix old and new files.
V=$(date +%Y%m%d%H%M)
sed -i -E "s#(css/app\.css|js/app\.js)(\?v=[0-9]+)?\"#\1?v=$V\"#g" app.html
for f in js/*.js; do sed -i -E "s#(from '\./[a-z0-9-]+\.js)(\?v=[0-9]+)?'#\1?v=$V'#g" "$f"; done
sed -i -E "s#const V='[0-9]+'#const V='$V'#" app.html
echo "$V" > version.txt
echo "Version $V"
