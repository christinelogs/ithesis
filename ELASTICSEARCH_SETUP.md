# Elasticsearch Setup Guide for iThesis

## 🚀 **Quick Setup for Localhost**

### **Step 1: Install Elasticsearch**

#### **Option A: Using Chocolatey (Windows)**
```bash
# Install Chocolatey if not already installed
# Then install Elasticsearch
choco install elasticsearch

# Start Elasticsearch service
net start elasticsearch
```

#### **Option B: Manual Installation**
1. **Download Elasticsearch**: Go to https://www.elastic.co/downloads/elasticsearch
2. **Download version 8.11.0** (compatible with our setup)
3. **Extract** to `C:\elasticsearch` (or your preferred location)
4. **Run**: `C:\elasticsearch\bin\elasticsearch.bat`

#### **Option C: Using Docker (if you have Docker)**
```bash
docker run -d --name elasticsearch -p 9200:9200 -p 9300:9300 -e "discovery.type=single-node" elasticsearch:8.11.0
```

### **Step 2: Verify Installation**
Open your browser and go to: `http://localhost:9200`

You should see something like:
```json
{
  "name": "your-computer-name",
  "cluster_name": "elasticsearch",
  "cluster_uuid": "...",
  "version": {
    "number": "8.11.0"
  }
}
```

### **Step 3: Configure iThesis for Elasticsearch**

#### **Environment Variables (Optional)**
Create a `.env` file in the `backend` folder:
```env
ES_URL=http://localhost:9200
ES_INDEX=ithesis
```

#### **Or set environment variables:**
```bash
# Windows Command Prompt
set ES_URL=http://localhost:9200
set ES_INDEX=ithesis

# Windows PowerShell
$env:ES_URL="http://localhost:9200"
$env:ES_INDEX="ithesis"
```

### **Step 4: Start iThesis with Elasticsearch**

1. **Start Elasticsearch** (if not already running)
2. **Start iThesis backend**:
   ```bash
   cd backend
   python manage.py runserver 8001
   ```
3. **Start iThesis frontend**:
   ```bash
   npm run dev
   ```

### **Step 5: Initialize Search Index**

1. **Go to**: `http://localhost:8001/api/search/status/`
2. **Check if Elasticsearch is connected**
3. **Rebuild the search index**: `http://localhost:8001/api/search/rebuild-index/` (POST request)

## 🔧 **Advanced Configuration**

### **Elasticsearch Configuration File**
Edit `C:\elasticsearch\config\elasticsearch.yml`:

```yaml
# Network settings
network.host: localhost
http.port: 9200

# Memory settings (adjust based on your system)
# Uncomment and adjust if needed:
# bootstrap.memory_lock: true
# -Xms1g
# -Xmx1g

# Security (disable for localhost)
xpack.security.enabled: false
xpack.security.enrollment.enabled: false
```

### **Performance Tuning**
For better performance on localhost:

```yaml
# In elasticsearch.yml
indices.memory.index_buffer_size: 20%
indices.queries.cache.size: 10%
```

## 🚨 **Troubleshooting**

### **Common Issues:**

#### **1. Elasticsearch won't start**
- **Check Java**: Elasticsearch requires Java 11 or higher
- **Check ports**: Make sure ports 9200 and 9300 are not in use
- **Check logs**: Look in `C:\elasticsearch\logs\` for error messages

#### **2. Connection refused**
- **Verify Elasticsearch is running**: Go to `http://localhost:9200`
- **Check firewall**: Windows Firewall might be blocking the connection
- **Check antivirus**: Some antivirus software blocks Elasticsearch

#### **3. Memory issues**
- **Increase heap size**: Edit `C:\elasticsearch\config\jvm.options`
- **Uncomment and adjust**: `-Xms1g` and `-Xmx1g`

#### **4. Index creation fails**
- **Check Elasticsearch logs**: Look for specific error messages
- **Verify permissions**: Make sure Elasticsearch has write permissions
- **Check disk space**: Ensure sufficient disk space

### **Useful Commands:**

```bash
# Check Elasticsearch status
curl http://localhost:9200/_cluster/health

# Check indices
curl http://localhost:9200/_cat/indices

# Delete index (if needed)
curl -X DELETE http://localhost:9200/ithesis

# Check index mapping
curl http://localhost:9200/ithesis/_mapping
```

## 📊 **Monitoring**

### **Elasticsearch Head (Optional)**
Install Elasticsearch Head for a web interface:
```bash
# Install via npm
npm install -g elasticsearch-head

# Start
elasticsearch-head
# Then go to http://localhost:9100
```

### **Health Checks**
- **Cluster health**: `http://localhost:9200/_cluster/health`
- **Node info**: `http://localhost:9200/_nodes`
- **Index stats**: `http://localhost:9200/ithesis/_stats`

## 🎯 **Expected Results**

After setup, you should have:
- ✅ Elasticsearch running on `http://localhost:9200`
- ✅ iThesis backend with search endpoints
- ✅ Fast, full-text search across all theses
- ✅ Search suggestions and autocomplete
- ✅ Advanced filtering capabilities

## 🔄 **Maintenance**

### **Regular Tasks:**
1. **Monitor disk usage**: Elasticsearch indices can grow large
2. **Backup indices**: Export important data regularly
3. **Update Elasticsearch**: Keep version updated for security

### **Index Management:**
- **Rebuild index**: When adding new theses or changing structure
- **Clear cache**: If search results seem outdated
- **Optimize index**: For better performance

## 🆘 **Need Help?**

If you encounter issues:
1. **Check Elasticsearch logs**: `C:\elasticsearch\logs\`
2. **Verify network connectivity**: `telnet localhost 9200`
3. **Test with curl**: `curl http://localhost:9200`
4. **Check iThesis logs**: Look in Django console output

---

**Note**: This setup is optimized for localhost/campus use. For production deployment, additional security and performance configurations would be needed.
