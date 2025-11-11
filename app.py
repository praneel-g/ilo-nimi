from flask import Flask, request, jsonify, render_template
from find_morae import find_morae_combinations
import sqlite3
import re
import traceback

app = Flask(__name__, static_folder='static')

TOKI_PONA_PATTERN = re.compile(r'^[a-z]+$')

@app.route('/find_morae', methods=['POST'])
def find_morae():
    try:
        data = request.get_json()
        word = data.get('word', '').strip()
        allow_ku_suli = data.get('allowKuSuli', True)
        allow_ku_lili = data.get('allowKuLili', True)

        if not word:
            return jsonify({"error": "No word provided."}), 400

        if not TOKI_PONA_PATTERN.match(word):
            return jsonify({"error": "Invalid characters in word. Use lowercase letters only."}), 400

        result = find_morae_combinations(word, allow_ku_suli, allow_ku_lili)
        return jsonify(result)

    except Exception as e:
        print("Error in /find_morae route:", e)
        traceback.print_exc()
        return jsonify({"error": f"Internal error: {str(e)}"}), 500

@app.route('/')
def home():
    return render_template('index.html')

if __name__ == '__main__':
    app.run()
