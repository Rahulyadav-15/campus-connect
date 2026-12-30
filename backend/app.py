import os
from flask import Flask, jsonify, request
from flask_cors import CORS
from supabase import create_client, Client
from postgrest import APIError
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

supabase: Client = create_client(
    os.environ.get("SUPABASE_URL"),
    os.environ.get("SUPABASE_PUBLISHABLE_KEY")
)


def api_error(message, status_code):
    return jsonify({"error": message}), status_code


@app.get('/api/events')
def get_events():
    try:
        response = supabase.table('events').select('*').execute()
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error.message, 500)


@app.get('/api/events/<event_id>')
def get_event(event_id):
    try:
        response = supabase.table('events').select('*').eq('id', event_id).maybe_single().execute()
        if response.data is None:
            return api_error('Event not found', 404)
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error.message, 500)


@app.post('/api/registrations')
def create_registration():
    data = request.get_json(silent=True) or {}
    user_id = data.get('user_id')
    event_id = data.get('event_id')
    if not user_id or not event_id:
        return api_error('user_id and event_id are required', 400)

    try:
        user = supabase.table('users').select('id').eq('id', user_id).maybe_single().execute()
        if user.data is None:
            return api_error('User not found', 404)

        event = supabase.table('events').select('id, capacity').eq('id', event_id).maybe_single().execute()
        if event.data is None:
            return api_error('Event not found', 404)

        duplicate = supabase.table('registrations').select('id').eq('user_id', user_id).eq('event_id', event_id).execute()
        if duplicate.data:
            return api_error('User is already registered for this event', 409)

        registrations = supabase.table('registrations').select('id').eq('event_id', event_id).execute()
        capacity = event.data.get('capacity')
        if capacity is not None and len(registrations.data) >= capacity:
            return api_error('Event is full', 409)

        created = supabase.table('registrations').insert({
            'user_id': user_id,
            'event_id': event_id
        }).execute()
        return jsonify(created.data[0]), 201
    except APIError as error:
        return api_error(error.message, 500)


@app.get('/api/me/registrations')
def get_my_registrations():
    user_id = request.args.get('user_id')
    if not user_id:
        return api_error('user_id query parameter is required', 400)
    try:
        response = (supabase.table('registrations')
                    .select('id, user_id, event_id, created_at, events(id, organizer_id, capacity, title, status)')
                    .eq('user_id', user_id).execute())
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error.message, 500)


@app.get('/api/events/<event_id>/registrations')
def get_event_registrations(event_id):
    try:
        event = supabase.table('events').select('id').eq('id', event_id).maybe_single().execute()
        if event.data is None:
            return api_error('Event not found', 404)
        response = (supabase.table('registrations')
                    .select('id, user_id, event_id, created_at, users(id, email, role)')
                    .eq('event_id', event_id).execute())
        return jsonify(response.data), 200
    except APIError as error:
        return api_error(error.message, 500)

@app.route('/')
def index():
    try:
        response = supabase.table('users').select("*").execute()
    except APIError as error:
        return f'<p>Error loading users: {error.message}</p>'

    users = response.data
    print("SUPABASE DATA:", users)

    html = '<h1>users</h1><ul>'
    for user in users:
        html += f'<li>{user["email"]}</li>'
    html += '</ul>'

    return html

if __name__ == '__main__':
    app.run(debug=True)

